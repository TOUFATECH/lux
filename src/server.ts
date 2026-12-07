// Serveur HTTP de LUX (Node, sans dépendance).
// Ordre de traitement d'une requête :
//   LUX Shield    → bots, scanners, IP bannies, limites de débit
//   /_lux/…       → fichiers compilés (JS des îlots, CSS), pré-compressés
//   public/…      → fichiers statiques
//   sitemap/robots→ générés automatiquement
//   route.ts      → route API (Request / Response standards du Web)
//   page.tsx      → rendu HTML (GET) ou action de formulaire (POST)
//   sinon         → page 404

import { createHash, randomBytes } from "node:crypto";
import { createReadStream, existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants as zlib, createBrotliCompress, createGzip, gzipSync } from "node:zlib";
import type { Manifest } from "./build.js";
import { checkRateLimit, clientIp, isRateLimit, sameOrigin } from "./guard.js";
import { mergeMetadata, renderHead, type Metadata } from "./metadata.js";
import { getRedirect, isLocalUrl, isNotFound } from "./navigation.js";
import { escapeAttr, escapeHtml, renderToString, type RenderContext } from "./render.js";
import { createMatcher, type RouteEntry } from "./router.js";
import { robotsTxt, sitemapXml } from "./seo.js";
import { createVNode, type Component } from "./shared.js";
import { checkForm, cleanForm, formFields, inspect, reportBot } from "./shield.js";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".webmanifest": "application/manifest+json",
};
const COMPRESSIBLE = /^(text\/|application\/(json|xml|manifest)|image\/svg)/;

// En-têtes de sécurité ajoutés à toutes les réponses.
const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-site",
  "X-DNS-Prefetch-Control": "off",
};

// Politique de sécurité du contenu (CSP) par défaut : bloque les scripts injectés.
// Modifiable par page ou layout : export const csp = { "img-src": "'self' https://images.unsplash.com" }
// ou désactivée : export const csp = false
const DEFAULT_CSP: Record<string, string> = {
  "default-src": "'self'",
  "script-src": "'self' 'nonce-{nonce}'",
  "style-src": "'self' 'unsafe-inline'",
  "img-src": "'self' data: https:",
  "font-src": "'self' data:",
  "connect-src": "'self'",
  "frame-ancestors": "'self'",
  "base-uri": "'self'",
  "form-action": "'self'",
  "object-src": "'none'",
};

const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const MAX_BODY = 10 * 1024 * 1024; // 10 Mo maximum par requête
const MAX_URL = 8 * 1024; // 8 Ko maximum pour une URL

// En-tête Host valide : nom de domaine ou IP, port facultatif. Bloque l'injection d'hôte.
const VALID_HOST = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*(:\d{1,5})?$|^\[[0-9a-f:.]+\](:\d{1,5})?$/i;
// LUX_ALLOWED_HOSTS=toufatech.com,www.toufatech.com → seuls ces domaines sont servis.
const allowedHosts = () =>
  (process.env.LUX_ALLOWED_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);

export interface LuxServerOptions {
  root: string;
  dev?: boolean;
}

export interface LuxServer {
  server: Server;
  /** À appeler après une recompilation (mode dev) : recharge le manifeste et prévient le navigateur. */
  reload(): void;
  /** Gestionnaire brut, utile pour l'intégrer à un autre serveur ou dans les tests. */
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>;
}

type Params = Record<string, string | string[]>;

export function createLuxServer({ root, dev = false }: LuxServerOptions): LuxServer {
  root = resolve(root);
  const outDir = join(root, ".lux");
  const clientDir = join(outDir, "client");
  const publicDir = join(root, "public");
  const manifestPath = join(outDir, "manifest.json");
  const readManifest = (): Manifest => {
    if (!existsSync(manifestPath)) throw new Error("LUX : aucun build trouvé. Lance d'abord « lux build ».");
    return JSON.parse(readFileSync(manifestPath, "utf8"));
  };
  let manifest = readManifest();
  let match = createMatcher(manifest.routes);
  const realPublic = existsSync(publicDir) ? realpathSync(publicDir) : publicDir;
  const realClient = existsSync(clientDir) ? realpathSync(clientDir) : clientDir;
  if (!dev) productionChecks();
  const shouldInline = (css: string[]) =>
    !dev && process.env.LUX_INLINE_CSS !== "off" && css.reduce((n, h) => n + readCss(h).length, 0) < 10_240;
  // Contenu des petits CSS gardé en mémoire pour être inclus directement dans la page.
  const cssText = new Map<string, string>();
  const readCss = (href: string): string => {
    let t = cssText.get(href);
    if (t === undefined) {
      t = readFileSync(join(clientDir, href.slice("/_lux/".length)), "utf8");
      cssText.set(href, t);
    }
    return t;
  };
  const reloadClients = new Set<ServerResponse>();
  // Cache des pages (export const cache = secondes). Désactivé en dev.
  const pageCache = new Map<string, { html: string; nonce: string; csp: string; expires: number }>();
  const MAX_CACHE = 500;

  /** Charge un module compilé. En dev, on ajoute l'identifiant de build pour éviter le cache. */
  const load = (name: string): Promise<Record<string, any>> => {
    const url = pathToFileURL(join(outDir, "server", name + ".js")).href;
    return import(dev ? `${url}?v=${manifest.buildId}` : url);
  };

  async function handle(req: IncomingMessage, res: ServerResponse) {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    // HSTS : force HTTPS pour un an quand le site est servi en HTTPS.
    if (!dev && isHttps(req)) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");

    const method = (req.method ?? "GET").toUpperCase();
    if ((req.url ?? "").length > MAX_URL) return send(res, 414, "Adresse trop longue");
    if (!METHODS.includes(method)) return send(res, 405, "Méthode non autorisée");
    // Hôte forgé (injection d'en-tête Host) → refusé.
    const host = String(req.headers.host ?? "");
    if (!VALID_HOST.test(host)) return send(res, 400, "Hôte invalide");
    const allowed = allowedHosts();
    if (allowed.length && !allowed.includes(host.toLowerCase().replace(/:\d+$/, ""))) return send(res, 421, "Hôte non autorisé");
    let url: URL;
    try {
      url = new URL(req.url ?? "/", "http://localhost");
    } catch {
      return send(res, 400, "Requête invalide");
    }
    const pathname = url.pathname;

    // LUX Shield : bots, scanners, IP bannies, débit.
    const verdict = inspect(req, pathname, dev);
    if (!verdict.ok) {
      if (verdict.retryAfter) res.setHeader("Retry-After", String(verdict.retryAfter));
      return send(res, verdict.status, verdict.message);
    }

    try {
      // Rechargement automatique en développement (Server-Sent Events).
      if (dev && pathname === "/_lux/reload") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
        res.write(": ok\n\n");
        reloadClients.add(res);
        req.on("close", () => reloadClients.delete(res));
        return;
      }

      if (pathname.startsWith("/_lux/")) {
        const file = safeJoin(clientDir, pathname.slice("/_lux/".length));
        // Tous les fichiers compilés ont une empreinte : cache d'un an, jamais revalidés.
        const immutable = !dev;
        if (file && inside(file, realClient) && serveFile(req, res, file, immutable ? "public, max-age=31536000, immutable" : "no-cache")) return;
        return send(res, 404, "Introuvable");
      }

      if ((method === "GET" || method === "HEAD") && pathname !== "/") {
        const file = safeJoin(publicDir, pathname.slice(1));
        if (file && inside(file, realPublic) && serveFile(req, res, file, dev ? "no-cache" : "public, max-age=3600")) return;
      }

      // Innovation LUX : sitemap.xml et robots.txt générés automatiquement
      // (sauf si tu fournis les tiens dans public/).
      if (method === "GET" && (pathname === "/sitemap.xml" || pathname === "/robots.txt")) {
        const site = siteUrl(req);
        if (pathname === "/robots.txt") return sendBody(req, res, 200, robotsTxt(site), "text/plain; charset=utf-8");
        return sendBody(req, res, 200, await sitemapXml(site, manifest.routes, load), "application/xml; charset=utf-8");
      }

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
      return await renderNotFound(req, res, url);
    } catch (err) {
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
      if (isNotFound(err)) return await renderNotFound(req, res, url);
      console.error("[LUX]", err);
      if (res.headersSent) return void res.end();
      // En production, aucun détail technique n'est montré au visiteur.
      const detail = dev && err instanceof Error ? `<pre>${escapeHtml(err.stack ?? err.message)}</pre>` : "";
      return send(res, 500, `<!doctype html><meta charset="utf-8"><title>Erreur</title><h1>Erreur serveur</h1>${detail}`, "text/html; charset=utf-8");
    }
  }

  // Construit une Request standard du Web à partir de la requête Node.
  async function toWebRequest(req: IncomingMessage, url: URL): Promise<Request | null> {
    const method = (req.method ?? "GET").toUpperCase();
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
      else if (v != null) headers.set(k, v);
    }
    let body: ArrayBuffer | undefined;
    if (method !== "GET" && method !== "HEAD") {
      const raw = await readBody(req);
      if (raw === null) return null;
      body = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
    }
    const host = req.headers.host ?? "localhost";
    return new Request(new URL(url.pathname + url.search, `http://${host}`), { method, headers, body });
  }

  // Innovation LUX : export const rateLimit = { max, window } dans une route ou une page.
  // Relâchée en développement pour pouvoir tester ses formulaires à volonté.
  function limited(req: IncomingMessage, res: ServerResponse, route: RouteEntry, mod: Record<string, any>, json = false): boolean {
    if (dev || !isRateLimit(mod.rateLimit)) return false;
    const r = checkRateLimit(`${route.path}|${clientIp(req)}`, mod.rateLimit);
    res.setHeader("RateLimit-Limit", String(mod.rateLimit.max));
    res.setHeader("RateLimit-Remaining", String(r.remaining));
    if (r.retryAfter === null) return false;
    res.setHeader("Retry-After", String(r.retryAfter));
    const message = `Trop de requêtes, réessaie dans ${r.retryAfter} s.`;
    // Routes API : réponse JSON, lisible directement par le code qui fait le fetch.
    if (json) send(res, 429, JSON.stringify({ erreur: message }), "application/json; charset=utf-8");
    else send(res, 429, message);
    return true;
  }

  // Route API : Request standard en entrée, Response standard en sortie.
  async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL, route: RouteEntry, params: Params) {
    const mod = await load(route.route!);
    const method = (req.method ?? "GET").toUpperCase();
    let handler = mod[method];
    if (!handler && method === "HEAD") handler = mod.GET;
    if (typeof handler !== "function") {
      res.setHeader("Allow", METHODS.filter((m) => typeof mod[m] === "function").join(", "));
      return send(res, 405, "Méthode non autorisée");
    }
    // Anti-CSRF : un autre site ne peut pas appeler tes routes API d'écriture
    // depuis le navigateur d'un visiteur. Pour une API publique : export const cors = true.
    const writing = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
    if (writing && mod.cors !== true && isCrossSite(req)) {
      return send(res, 403, JSON.stringify({ erreur: "Appel refusé : origine différente." }), "application/json; charset=utf-8");
    }
    if (limited(req, res, route, mod, true)) return;
    const request = await toWebRequest(req, url);
    if (!request) return send(res, 413, "Requête trop volumineuse");

    const response: unknown = await handler(request, { params });
    if (!(response instanceof Response)) throw new Error(`LUX : ${route.path} ${method} doit renvoyer une Response`);
    res.statusCode = response.status;
    response.headers.forEach((v, k) => res.setHeader(k, v));
    const buf = method === "HEAD" ? null : Buffer.from(await response.arrayBuffer());
    res.end(buf);
  }

  // Innovation LUX : action de formulaire dans la page (export async function action).
  // Un <form method="post"> fonctionne même sans JavaScript ; le résultat de
  // l'action est passé à la page dans la prop actionData.
  // LUX Shield vérifie : origine (CSRF), honeypot, jeton signé, délai humain.
  async function handleAction(req: IncomingMessage, res: ServerResponse, url: URL, route: RouteEntry, params: Params) {
    const mod = await load(route.page!);
    if (typeof mod.action !== "function") {
      res.setHeader("Allow", "GET, HEAD");
      return send(res, 405, "Méthode non autorisée");
    }
    if (!sameOrigin(req)) return send(res, 403, "Formulaire refusé : origine inconnue (protection CSRF).");
    if (limited(req, res, route, mod)) return;
    const request = await toWebRequest(req, url);
    if (!request) return send(res, 413, "Requête trop volumineuse");
    let formData: FormData;
    try {
      formData = await request.clone().formData();
    } catch {
      formData = new FormData();
    }

    const check = checkForm(formData, url.pathname);
    if (check === "expired") return send(res, 403, "Formulaire expiré : recharge la page et réessaie.");
    if (check === "bot") {
      // On fait comme si tout allait bien : le robot ne sait pas qu'il a été repéré.
      console.warn(`[LUX Shield] Robot bloqué sur ${url.pathname} (${clientIp(req)})`);
      reportBot(req, dev); // compte pour le bannissement automatique
      return renderPage(req, res, url, route, params, 200);
    }

    const result = await mod.action({ request, formData: cleanForm(formData), params });
    if (result instanceof Response) {
      res.statusCode = result.status;
      result.headers.forEach((v, k) => res.setHeader(k, v));
      return void res.end(Buffer.from(await result.arrayBuffer()));
    }
    return renderPage(req, res, url, route, params, 200, result);
  }

  function siteUrl(req: IncomingMessage): string {
    if (process.env.LUX_SITE_URL) return process.env.LUX_SITE_URL.replace(/\/$/, "");
    return `${isHttps(req) ? "https" : "http"}://${req.headers.host ?? "localhost"}`;
  }

  // Rendu d'une page : page enveloppée dans ses layouts, puis document HTML complet.
  async function renderPage(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
    route: RouteEntry,
    params: Params,
    status: number,
    actionData?: unknown,
  ) {
    const searchParams = Object.fromEntries(url.searchParams);
    const pageMod = await load(route.page!);

    // Innovation LUX : export const cache = 60 → HTML gardé 60 s en mémoire.
    const ttl = Number(pageMod.cache);
    const cacheable = !dev && status === 200 && actionData === undefined && ttl > 0 && req.method !== "POST";
    const cacheKey = url.pathname + url.search;
    if (cacheable) {
      const hit = pageCache.get(cacheKey);
      if (hit && hit.expires > Date.now()) {
        // Nouveau nonce à chaque réponse, même servie depuis le cache.
        const fresh = randomBytes(16).toString("base64");
        res.setHeader("X-Lux-Cache", "HIT");
        if (hit.csp) res.setHeader("Content-Security-Policy", hit.csp.split(hit.nonce).join(fresh));
        return sendBody(req, res, 200, hit.html.split(`nonce="${hit.nonce}"`).join(`nonce="${fresh}"`), "text/html; charset=utf-8", "no-cache");
      }
    }

    const css = [...route.layouts, route.page!].flatMap((n) => manifest.css[n] ?? []);
    // Accélération : en-tête Link de préchargement du CSS. Cloudflare le transforme
    // automatiquement en « 103 Early Hints » : le navigateur télécharge le CSS
    // pendant que le serveur calcule encore la page.
    if (css.length && !shouldInline(css)) res.setHeader("Link", css.map((h) => `<${h}>; rel=preload; as=style`).join(", "));

    const layoutMods = await Promise.all(route.layouts.map(load));
    const mods = [...layoutMods, pageMod];
    const metas: Metadata[] = [];
    for (const mod of mods) {
      if (typeof mod.generateMetadata === "function") metas.push(await mod.generateMetadata({ params, searchParams }));
      else if (mod.metadata) metas.push(mod.metadata);
    }

    let tree: unknown = createVNode(pageMod.default as Component, { params, searchParams, actionData });
    for (let i = layoutMods.length - 1; i >= 0; i--) {
      tree = createVNode(layoutMods[i].default as Component, { params, children: tree });
    }

    const nonce = randomBytes(16).toString("base64");
    const ctx: RenderContext = {
      islands: new Set(),
      formFields: () => formFields(url.pathname),
      islandSrc: (id) => manifest.islands[id] ?? "",
      nonce,
    };
    const body = await renderToString(tree, ctx);
    const meta = mergeMetadata(metas);
    const html = documentHtml(meta, css, body, ctx.islands, nonce);
    const csp = buildCsp(mods, nonce);
    if (csp) res.setHeader("Content-Security-Policy", csp);

    if (cacheable) {
      if (pageCache.size >= MAX_CACHE) pageCache.delete(pageCache.keys().next().value!);
      pageCache.set(cacheKey, { html, nonce, csp, expires: Date.now() + ttl * 1000 });
      res.setHeader("X-Lux-Cache", "MISS");
    }
    sendBody(req, res, status, html, "text/html; charset=utf-8", "no-cache");
  }

  async function renderNotFound(req: IncomingMessage, res: ServerResponse, url: URL) {
    if (manifest.notFound) {
      // La page 404 utilise le layout racine s'il existe.
      const layouts = manifest.rootLayout ? [manifest.rootLayout] : [];
      const fake: RouteEntry = { path: "", segments: [], page: manifest.notFound, layouts };
      return renderPage(req, res, url, fake, {}, 404);
    }
    send(res, 404, "<!doctype html><meta charset=\"utf-8\"><title>404</title><h1>404 — Page introuvable</h1>", "text/html; charset=utf-8");
  }

  function documentHtml(meta: ReturnType<typeof mergeMetadata>, css: string[], body: string, islands: Set<string>, nonce: string): string {
    const lang = /^[A-Za-z-]{2,20}$/.test(meta.lang ?? "") ? meta.lang : "fr";
    const n = escapeAttr(nonce);
    // Accélération : un CSS de moins de 10 Ko est inclus directement dans la page
    // (un aller-retour réseau en moins → premier affichage plus rapide sur mobile).
    // Au-delà, fichier séparé mis en cache un an. LUX_INLINE_CSS=off pour désactiver.
    const inlineCss = shouldInline(css);
    const links = inlineCss
      ? `<style nonce="${n}">${css.map(readCss).join("").replace(/<\/style/gi, "<\\/style")}</style>`
      : css.map((href) => `<link rel="stylesheet" href="${href}">`).join("");
    // Accélération : le script de démarrage, les îlots de la page et leurs
    // dépendances sont tous préchargés d'un coup dès le <head> (pas de cascade).
    const bootUrl = manifest.boot ?? "";
    let boot = "";
    if (islands.size > 0 && bootUrl) {
      const files = new Set<string>();
      const add = (u: string) => {
        if (!u || files.has(u)) return;
        files.add(u);
        for (const d of manifest.deps?.[u] ?? []) add(d);
      };
      add(bootUrl);
      for (const id of islands) add(manifest.islands[id]);
      boot = [...files].map((u) => `<link rel="modulepreload" href="${escapeAttr(u)}">`).join("") +
        `<script type="module" src="${escapeAttr(bootUrl)}" nonce="${n}"></script>`;
    }
    // Innovation LUX : navigation instantanée. Quand le visiteur survole ou
    // touche un lien, le navigateur PRÉ-REND la page suivante en arrière-plan
    // (Speculation Rules) : au clic, elle s'affiche immédiatement, sans routeur JS.
    // LUX_PREFETCH=prefetch (téléchargement seul) ou off.
    const mode = process.env.LUX_PREFETCH ?? "prerender";
    const rule = {
      // Jamais de pré-rendu des liens qui font une action (déconnexion, suppression…).
      where: { and: [{ href_matches: "/*" }, { not: { href_matches: "/api/*" } }, { not: { selector_matches:
        "[rel~=nofollow], [data-no-prefetch], [download], a[href*=logout i], a[href*=deconnexion i], a[href*=signout i], a[href*=sign-out i], a[href*=supprimer i], a[href*=delete i]" } }] },
      eagerness: "moderate",
    };
    const speculation = mode === "off" ? "" :
      `<script type="speculationrules" nonce="${n}">${JSON.stringify(
        mode === "prefetch" ? { prefetch: [rule] } : { prerender: [rule], prefetch: [{ ...rule, eagerness: "conservative" }] },
      )}</script>`;
    const live = dev ? `<script nonce="${n}">new EventSource("/_lux/reload").onmessage=()=>location.reload()</script>` : "";
    return (
      `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width, initial-scale=1">` +
      renderHead(meta) + links + boot + speculation +
      `</head><body>${body}${live}</body></html>`
    );
  }

  const server = createHttpServer((req, res) => void handle(req, res));
  // Protection contre les attaques par lenteur (Slowloris) et les en-têtes géants.
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 100;

  return {
    server,
    handle,
    reload() {
      manifest = readManifest();
      match = createMatcher(manifest.routes);
      pageCache.clear();
      cssText.clear();
      for (const c of reloadClients) c.write("data: reload\n\n");
    },
  };
}

/** Vrai si le vrai chemin du fichier (liens symboliques résolus) reste dans le dossier. */
function inside(file: string, realBase: string): boolean {
  try {
    const real = realpathSync(file);
    return real === realBase || real.startsWith(realBase + sep);
  } catch {
    return false;
  }
}

/** Alertes de configuration au démarrage en production. */
function productionChecks() {
  const warn = (m: string) => console.warn(`  ⚠️  ${m}`);
  if (!process.env.LUX_SECRET) warn("LUX_SECRET non défini : les jetons de formulaire changent à chaque redémarrage. Définis une clé de 32+ caractères.");
  else if (process.env.LUX_SECRET.length < 32) warn("LUX_SECRET trop court : mets au moins 32 caractères aléatoires.");
  if (!process.env.LUX_SITE_URL) warn("LUX_SITE_URL non défini : le sitemap utilisera l'hôte de la requête.");
  if (!process.env.LUX_ALLOWED_HOSTS) warn("LUX_ALLOWED_HOSTS non défini : conseillé (ex. toufatech.com,www.toufatech.com).");
  if (process.env.LUX_SHIELD === "off") warn("LUX_SHIELD=off : la protection anti-bot est DÉSACTIVÉE.");
  if (process.env.LUX_CSP === "off") warn("LUX_CSP=off : la protection anti-XSS (CSP) est DÉSACTIVÉE.");
}

/** Assemble la CSP : défaut LUX, puis les `export const csp` des layouts et de la page. */
function buildCsp(mods: Record<string, any>[], nonce: string): string {
  if (process.env.LUX_CSP === "off") return "";
  const directives: Record<string, string> = { ...DEFAULT_CSP };
  for (const mod of mods) {
    if (mod.csp === false) return "";
    if (mod.csp && typeof mod.csp === "object") Object.assign(directives, mod.csp);
  }
  return Object.entries(directives)
    .map(([k, v]) => `${k} ${v.replace("{nonce}", nonce)}`.trim())
    .join("; ");
}

function isHttps(req: IncomingMessage): boolean {
  if ((req.socket as any).encrypted) return true;
  return process.env.LUX_TRUST_PROXY === "1" && req.headers["x-forwarded-proto"] === "https";
}

/** Vrai si la requête vient d'un autre site (navigateur). Les appels serveur-à-serveur passent. */
function isCrossSite(req: IncomingMessage): boolean {
  const site = req.headers["sec-fetch-site"];
  if (site === "cross-site") return true;
  if (req.headers.origin) return !sameOrigin(req);
  return false;
}

/** Joint un chemin d'URL à un dossier en interdisant de sortir du dossier (../). */
function safeJoin(base: string, rel: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  // Les fichiers et dossiers cachés (.env, .git…) ne sont jamais servis.
  if (decoded.split(/[\\/]/).some((p) => p.startsWith("."))) return null;
  const full = resolve(base, decoded);
  return full === base || full.startsWith(base + sep) ? full : null;
}

/** Choisit la meilleure compression acceptée par le navigateur. */
function pickEncoding(req: IncomingMessage): "br" | "gzip" | null {
  const ae = String(req.headers["accept-encoding"] ?? "");
  if (/\bbr\b/.test(ae)) return "br";
  if (/\bgzip\b/.test(ae)) return "gzip";
  return null;
}

function serveFile(req: IncomingMessage, res: ServerResponse, file: string, cache: string): boolean {
  let st;
  try {
    st = statSync(file);
  } catch {
    return false;
  }
  if (!st.isFile()) return false;
  const type = MIME[extname(file).toLowerCase()] ?? "application/octet-stream";
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  res.setHeader("Vary", "Accept-Encoding");
  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304, { ETag: etag, "Cache-Control": cache });
    res.end();
    return true;
  }
  const headers: Record<string, string | number> = { "Content-Type": type, "Cache-Control": cache, ETag: etag };
  const enc = COMPRESSIBLE.test(type) && st.size > 1024 ? pickEncoding(req) : null;

  // Accélération : version pré-compressée par le build (.br / .gz) si elle existe…
  if (enc) {
    const pre = file + (enc === "br" ? ".br" : ".gz");
    if (existsSync(pre)) {
      headers["Content-Encoding"] = enc;
      headers["Content-Length"] = statSync(pre).size;
      res.writeHead(200, headers);
      if (req.method === "HEAD") res.end();
      else createReadStream(pre).pipe(res);
      return true;
    }
  }
  // …sinon compression à la volée pour les fichiers texte.
  if (enc) {
    headers["Content-Encoding"] = enc;
    res.writeHead(200, headers);
    if (req.method === "HEAD") {
      res.end();
      return true;
    }
    const z = enc === "br" ? createBrotliCompress({ params: { [zlib.BROTLI_PARAM_QUALITY]: 5 } }) : createGzip();
    createReadStream(file).pipe(z).pipe(res);
    return true;
  }
  headers["Content-Length"] = st.size;
  res.writeHead(200, headers);
  if (req.method === "HEAD") res.end();
  else createReadStream(file).pipe(res);
  return true;
}

/** Envoie un contenu texte avec ETag (réponse 304 si inchangé) et compression. */
function sendBody(req: IncomingMessage, res: ServerResponse, status: number, body: string, type: string, cache = "no-cache") {
  const etag = `W/"${createHash("sha1").update(body).digest("base64url").slice(0, 16)}"`;
  res.setHeader("Vary", "Accept-Encoding");
  res.setHeader("Cache-Control", cache);
  if (status === 200) {
    res.setHeader("ETag", etag);
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304);
      return void res.end();
    }
  }
  let buf: Buffer = Buffer.from(body);
  const enc = buf.length > 1024 ? pickEncoding(req) : null;
  if (enc === "br") buf = brotliCompressSync(buf, { params: { [zlib.BROTLI_PARAM_QUALITY]: 4 } });
  else if (enc === "gzip") buf = gzipSync(buf, { level: 6 });
  if (enc) res.setHeader("Content-Encoding", enc);
  res.writeHead(status, { "Content-Type": type, "Content-Length": buf.length });
  res.end(req.method === "HEAD" ? undefined : buf);
}

function readBody(req: IncomingMessage): Promise<Buffer | null> {
  return new Promise((ok, fail) => {
    // Refus immédiat si la taille annoncée dépasse la limite.
    if (Number(req.headers["content-length"]) > MAX_BODY) return ok(null);
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        req.destroy();
        ok(null);
      } else chunks.push(c);
    });
    req.on("end", () => ok(Buffer.concat(chunks)));
    req.on("error", fail);
  });
}

function send(res: ServerResponse, status: number, body: string, type = "text/plain; charset=utf-8") {
  if (res.headersSent) return void res.end();
  res.writeHead(status, { "Content-Type": type });
  res.end(body);
}
