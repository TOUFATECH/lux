// Serveur HTTP de LUX : il coordonne les autres modules, dans cet ordre :
//   1. contrôles     → en-têtes de sécurité, taille d'URL, méthode, Host, LUX Shield
//   2. /_lux/…       → fichiers compilés (static.ts)
//   3. public/…      → fichiers statiques (static.ts)
//   4. SEO           → sitemap.xml et robots.txt automatiques (seo.ts)
//   5. route.ts      → route API
//   6. page.tsx      → rendu HTML (GET) ou action de formulaire (POST)
//   7. sinon         → page 404

import { existsSync, readFileSync } from "node:fs";
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { OUT, type Manifest } from "../build/manifest.js";
import { resolveConfig, type ResolvedConfig } from "../config/config.js";
import { createVNode, type Component } from "../core/shared.js";
import { mergeMetadata, type Metadata } from "../render/metadata.js";
import { escapeHtml, renderToString, type RenderContext } from "../render/render.js";
import { getRedirect, isLocalUrl, isNotFound } from "../router/navigation.js";
import { createMatcher, type RouteEntry } from "../router/router.js";
import { buildCsp, checkHost, HSTS, productionWarnings, SECURITY_HEADERS } from "../security/headers.js";
import { clientIp, isCrossSite, isHttps, sameOrigin } from "../security/origin.js";
import { isLimit, RateLimiter } from "../security/rate-limit.js";
import { cleanForm, Shield, tokenTime } from "../security/shield.js";
import { DocumentBuilder } from "./document.js";
import { ImageService } from "./images.js";
import { buildRequest, isWrite, METHODS, send, sendBody, sendJson, sendWebResponse, toWebRequest } from "./http.js";
import { newNonce, PageCache } from "./page-cache.js";
import { robotsTxt, sitemapXml } from "./seo.js";
import { StaticDir } from "./static.js";

export interface LuxServerOptions {
  root: string;
  dev?: boolean;
  /** Réglages (sinon : valeurs par défaut + variables d'environnement) */
  config?: ResolvedConfig;
}

export interface LuxServer {
  server: Server;
  config: ResolvedConfig;
  /** À appeler après une recompilation (mode dev) : recharge le manifeste et prévient le navigateur. */
  reload(): void;
  /** Gestionnaire brut, utile pour l'intégrer à un autre serveur ou dans les tests. */
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>;
}

type Params = Record<string, string | string[]>;
type Module = Record<string, any>;

const HTML = "text/html; charset=utf-8";

const warned = new Set<string>();
const warnOnce = (key: string, message: string) => {
  if (!warned.has(key)) {
    warned.add(key);
    console.warn(message);
  }
};

/** Enveloppe la requête pour savoir si le code a lu ses en-têtes (cookies compris). */
function trackHeaders(request: Request, access: { headers: boolean }): Request {
  return new Proxy(request, {
    get(target, prop) {
      if (prop === "headers") access.headers = true;
      const v = Reflect.get(target, prop, target);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}

export function createLuxServer({ root, dev = false, config }: LuxServerOptions): LuxServer {
  root = resolve(root);
  const cfg = config ?? resolveConfig();
  const outDir = join(root, OUT.live);
  const manifestPath = join(outDir, "manifest.json");
  const readManifest = (): Manifest => {
    if (!existsSync(manifestPath)) throw new Error("LUX : aucun build trouvé. Lance d'abord « lux build ».");
    return JSON.parse(readFileSync(manifestPath, "utf8"));
  };

  let manifest = readManifest();
  let match = createMatcher(manifest.routes);
  const shield = new Shield(cfg, dev);
  const routeLimiter = new RateLimiter();
  const pageCache = new PageCache(cfg.performance.pageCacheSize);
  const doc = new DocumentBuilder(() => manifest, cfg, dev, join(outDir, "client"));
  // Fichiers compilés : empreinte dans le nom → cache d'un an. public/ : 1 heure.
  const compiled = new StaticDir(join(outDir, "client"), dev ? "no-cache" : "public, max-age=31536000, immutable");
  const publicFiles = new StaticDir(join(root, "public"), dev ? "no-cache" : "public, max-age=3600");
  const images = new ImageService(cfg, publicFiles, root);
  const reloadClients = new Set<ServerResponse>();

  if (!dev) for (const w of productionWarnings(cfg)) console.warn(`  ⚠️  ${w}`);

  /** Charge un module compilé. En dev, l'identifiant de build évite le cache de Node. */
  const load = (name: string): Promise<Module> => {
    const url = pathToFileURL(join(outDir, "server", name + ".js")).href;
    return import(dev ? `${url}?v=${manifest.buildId}` : url);
  };

  async function handle(req: IncomingMessage, res: ServerResponse) {
    // 1. Contrôles
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    if (!dev && cfg.security.hsts && isHttps(req, cfg.server.trustProxy)) res.setHeader("Strict-Transport-Security", HSTS);
    const method = (req.method ?? "GET").toUpperCase();
    if ((req.url ?? "").length > cfg.server.maxUrlLength) return send(res, 414, "Adresse trop longue");
    if (!METHODS.includes(method)) return send(res, 405, "Méthode non autorisée");
    const hostError = checkHost(String(req.headers.host ?? ""), cfg.site.allowedHosts);
    if (hostError) return send(res, hostError, hostError === 400 ? "Hôte invalide" : "Hôte non autorisé");
    let url: URL;
    try {
      url = new URL(req.url ?? "/", "http://localhost");
    } catch {
      return send(res, 400, "Requête invalide");
    }
    const pathname = url.pathname;
    const verdict = shield.inspect(req, pathname);
    if (!verdict.ok) {
      if (verdict.retryAfter) res.setHeader("Retry-After", String(verdict.retryAfter));
      return send(res, verdict.status, verdict.message);
    }

    try {
      if (dev && pathname === "/_lux/reload") return liveReload(req, res);

      // 2. Images optimisées, puis fichiers compilés
      if (pathname === "/_lux/image" && (method === "GET" || method === "HEAD")) return await images.handle(req, res, url);
      if (pathname.startsWith("/_lux/")) {
        if (compiled.serve(req, res, pathname.slice("/_lux/".length))) return;
        return send(res, 404, "Introuvable");
      }
      // 3. public/
      if ((method === "GET" || method === "HEAD") && pathname !== "/" && publicFiles.serve(req, res, pathname.slice(1))) return;

      // 4. SEO automatique (sauf si public/ fournit les siens)
      if (method === "GET" && pathname === "/robots.txt") return sendBody(req, res, 200, robotsTxt(siteUrl(req)), "text/plain; charset=utf-8");
      if (method === "GET" && pathname === "/sitemap.xml") {
        return sendBody(req, res, 200, await sitemapXml(siteUrl(req), manifest.routes, load), "application/xml; charset=utf-8");
      }

      // 5-6. Routes
      const found = match(pathname);
      if (found?.route.route) return await handleApi(req, res, url, found.route, found.params);
      if (found?.route.page) {
        if (method === "POST") return await handleAction(req, res, url, found.route, found.params);
        if (method !== "GET" && method !== "HEAD") {
          res.setHeader("Allow", "GET, HEAD, POST");
          return send(res, 405, "Méthode non autorisée");
        }
        return await renderPage(req, res, url, found.route, found.params, 200);
      }
      // 7. 404
      return await renderNotFound(req, res, url);
    } catch (err) {
      return handleError(err, req, res, url);
    }
  }

  async function handleError(err: unknown, req: IncomingMessage, res: ServerResponse, url: URL) {
    const redirect = getRedirect(err);
    if (redirect) {
      // Protection contre les redirections ouvertes (phishing).
      if (!redirect.external && !isLocalUrl(redirect.url)) {
        console.error(`[LUX] Redirection externe bloquée vers ${redirect.url} (ajoute { external: true } si c'est voulu)`);
        return send(res, 500, "Redirection refusée");
      }
      res.writeHead(redirect.status, { Location: redirect.url });
      return void res.end();
    }
    if (isNotFound(err)) return renderNotFound(req, res, url);
    console.error("[LUX]", err);
    if (res.headersSent) return void res.end();
    // En production, aucun détail technique n'est montré au visiteur.
    const detail = dev && err instanceof Error ? `<pre>${escapeHtml(err.stack ?? err.message)}</pre>` : "";
    send(res, 500, `<!doctype html><meta charset="utf-8"><title>Erreur</title><h1>Erreur serveur</h1>${detail}`, HTML);
  }

  function liveReload(req: IncomingMessage, res: ServerResponse) {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    res.write(": ok\n\n");
    reloadClients.add(res);
    req.on("close", () => reloadClients.delete(res));
  }

  function siteUrl(req: IncomingMessage): string {
    return cfg.site.url ?? `${isHttps(req, cfg.server.trustProxy) ? "https" : "http"}://${req.headers.host ?? "localhost"}`;
  }

  /** `export const rateLimit = { max, window }` d'une route ou d'une page. Relâché en dev. */
  function limited(req: IncomingMessage, res: ServerResponse, route: RouteEntry, mod: Module, json = false): boolean {
    if (dev || !isLimit(mod.rateLimit)) return false;
    const r = routeLimiter.hit(`${route.path}|${clientIp(req, cfg.server.trustProxy)}`, mod.rateLimit);
    res.setHeader("RateLimit-Limit", String(mod.rateLimit.max));
    res.setHeader("RateLimit-Remaining", String(r.remaining));
    if (r.retryAfter === null) return false;
    res.setHeader("Retry-After", String(r.retryAfter));
    const message = `Trop de requêtes, réessaie dans ${r.retryAfter} s.`;
    // Routes API : JSON, lisible directement par le code qui fait le fetch.
    if (json) sendJson(res, 429, { erreur: message });
    else send(res, 429, message);
    return true;
  }

  /** Route API : Request standard en entrée, Response standard en sortie. */
  async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL, route: RouteEntry, params: Params) {
    const mod = await load(route.route!);
    const method = (req.method ?? "GET").toUpperCase();
    const handler = mod[method] ?? (method === "HEAD" ? mod.GET : undefined);
    if (typeof handler !== "function") {
      res.setHeader("Allow", METHODS.filter((m) => typeof mod[m] === "function").join(", "));
      return send(res, 405, "Méthode non autorisée");
    }
    // Anti-CSRF : un autre site ne peut pas écrire via tes routes API (sauf export const cors = true).
    if (isWrite(method) && mod.cors !== true && isCrossSite(req, cfg.server.trustProxy)) {
      return sendJson(res, 403, { erreur: "Appel refusé : origine différente." });
    }
    if (limited(req, res, route, mod, true)) return;
    const request = await toWebRequest(req, url, cfg.server.maxBodySize, isHttps(req, cfg.server.trustProxy));
    if (!request) return sendJson(res, 413, { erreur: "Requête trop volumineuse." });

    const response: unknown = await handler(request, { params });
    if (!(response instanceof Response)) throw new Error(`LUX : ${route.path} ${method} doit renvoyer une Response`);
    await sendWebResponse(res, response, method === "HEAD");
  }

  /** Action de formulaire (export async function action) : marche même sans JavaScript.
   *  Vérifie l'origine (CSRF), le honeypot, le jeton signé et le délai humain. */
  async function handleAction(req: IncomingMessage, res: ServerResponse, url: URL, route: RouteEntry, params: Params) {
    const mod = await load(route.page!);
    if (typeof mod.action !== "function") {
      res.setHeader("Allow", "GET, HEAD");
      return send(res, 405, "Méthode non autorisée");
    }
    if (!sameOrigin(req, cfg.server.trustProxy)) return send(res, 403, "Formulaire refusé : origine inconnue (protection CSRF).");
    if (limited(req, res, route, mod)) return;
    const request = await toWebRequest(req, url, cfg.server.maxBodySize, isHttps(req, cfg.server.trustProxy));
    if (!request) return send(res, 413, "Requête trop volumineuse");
    const formData = await request.clone().formData().catch(() => new FormData());

    const check = shield.checkForm(formData, url.pathname);
    if (check === "expired") return send(res, 403, "Formulaire expiré : recharge la page et réessaie.");
    if (check === "bot") {
      // On fait comme si tout allait bien : le robot ne sait pas qu'il a été repéré.
      console.warn(`[LUX Shield] Robot bloqué sur ${url.pathname} (${clientIp(req, cfg.server.trustProxy)})`);
      shield.reportBot(req);
      return renderPage(req, res, url, route, params, 200, undefined, request);
    }

    const result = await mod.action({ request, formData: cleanForm(formData), params });
    if (result instanceof Response) return sendWebResponse(res, result);
    // Réaffichage (ex. erreur de saisie) : le formulaire garde son heure d'origine signée,
    // pour que l'humain puisse corriger et renvoyer tout de suite.
    return renderPage(req, res, url, route, params, 200, result, request, tokenTime(formData));
  }

  /** Rendu d'une page : la page dans ses layouts, puis le document HTML complet. */
  async function renderPage(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
    route: RouteEntry,
    params: Params,
    status: number,
    actionData?: unknown,
    request?: Request,
    formSince?: string,
  ) {
    const searchParams = Object.fromEntries(url.searchParams);
    const pathname = url.pathname;
    // La requête standard est donnée aux pages et layouts : le développeur y lit
    // ses en-têtes et ses cookies (LUX n'en gère aucun lui-même).
    // Filet de sécurité du cache : on note si la page ou un layout lit les en-têtes
    // (cookies…). Si oui, la réponse dépend du visiteur : elle n'est pas mise en cache.
    // Vitesse : la requête n'est construite que si le code la lit vraiment.
    const access = { headers: false };
    let tracked: Request | undefined;
    const getRequest = () =>
      (tracked ??= trackHeaders(request ?? buildRequest(req, url, isHttps(req, cfg.server.trustProxy)), access));
    const withRequest = <T extends object>(o: T): T & { request: Request } =>
      Object.defineProperty(o, "request", { get: getRequest, enumerable: true }) as T & { request: Request };
    const pageMod = await load(route.page!);

    // `export const cache = 60` → HTML gardé 60 s en mémoire (production).
    const ttl = Number(pageMod.cache);
    const cacheable = !dev && status === 200 && actionData === undefined && ttl > 0 && req.method !== "POST";
    const cacheKey = url.pathname + url.search;
    if (cacheable) {
      const hit = pageCache.get(cacheKey);
      if (hit) {
        res.setHeader("X-Lux-Cache", "HIT");
        if (hit.csp) res.setHeader("Content-Security-Policy", hit.csp);
        return sendBody(req, res, 200, hit.html, HTML);
      }
    }

    const css = doc.cssFor([...route.layouts, route.page!]);
    const link = doc.linkHeader(css);
    if (link) res.setHeader("Link", link);

    const layoutMods = await Promise.all(route.layouts.map(load));
    const mods = [...layoutMods, pageMod];
    const metas: Metadata[] = [];
    for (const mod of mods) {
      if (typeof mod.generateMetadata === "function") metas.push(await mod.generateMetadata(withRequest({ params, searchParams, pathname })));
      else if (mod.metadata) metas.push(mod.metadata);
    }

    let tree: unknown = createVNode(pageMod.default as Component, withRequest({ params, searchParams, actionData, pathname }));
    for (let i = layoutMods.length - 1; i >= 0; i--) {
      tree = createVNode(layoutMods[i].default as Component, withRequest({ params, children: tree, pathname }));
    }

    const nonce = newNonce();
    const ctx: RenderContext = {
      islands: new Set(),
      formFields: (delay) => shield.formFields(url.pathname, delay, formSince),
      islandSrc: (id) => manifest.islands[id] ?? "",
      nonce,
    };
    const body = await renderToString(tree, ctx);
    const html = doc.render(mergeMetadata(metas), css, body, ctx.islands, nonce);
    const csp = buildCsp(cfg, mods, nonce);
    if (csp) res.setHeader("Content-Security-Policy", csp);

    if (cacheable && access.headers) {
      warnOnce(route.page!, `[LUX] ${route.path || route.page} : page en cache qui lit la requête (cookies, en-têtes) → mise en cache annulée pour éviter de montrer la page d'un visiteur à un autre.`);
      res.setHeader("X-Lux-Cache", "BYPASS");
    } else if (cacheable) {
      pageCache.set(cacheKey, html, nonce, csp, ttl);
      res.setHeader("X-Lux-Cache", "MISS");
    }
    sendBody(req, res, status, html, HTML);
  }

  async function renderNotFound(req: IncomingMessage, res: ServerResponse, url: URL) {
    if (!manifest.notFound) {
      return send(res, 404, '<!doctype html><meta charset="utf-8"><title>404</title><h1>404 — Page introuvable</h1>', HTML);
    }
    // La page 404 utilise le layout racine s'il existe.
    const layouts = manifest.rootLayout ? [manifest.rootLayout] : [];
    return renderPage(req, res, url, { path: "", segments: [], page: manifest.notFound, layouts }, {}, 404);
  }

  const server = createHttpServer((req, res) => void handle(req, res));
  // Protection contre les attaques par lenteur (Slowloris) et les en-têtes géants.
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 100;

  return {
    server,
    config: cfg,
    handle,
    reload() {
      manifest = readManifest();
      match = createMatcher(manifest.routes);
      pageCache.clear();
      doc.reset();
      for (const c of reloadClients) c.write("data: reload\n\n");
    },
  };
}
