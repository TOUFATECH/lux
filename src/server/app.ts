// Cœur de LUX, indépendant de la plateforme : une requête entre, une Response sort.
// Aucun accès disque ni serveur HTTP ici : le même code tourne sur Node, Vercel et
// Cloudflare Workers. Chaque plateforme fournit un « adaptateur » (voir node.ts,
// et les cibles de build vercel / cloudflare) qui :
//   - charge les modules compilés (load),
//   - sert les fichiers statiques (avant d'appeler le cœur),
//   - indique l'IP du visiteur et si la connexion est en HTTPS.
//
// Ordre de traitement :
//   1. guard()   → taille d'URL, méthode, Host, LUX Shield (appelé aussi avant les fichiers statiques)
//   2. redirects → redirections de lux.config
//   3. SEO       → sitemap.xml, robots.txt automatiques
//   4. middleware.ts → contrôle commun (connexion…), avant TOUTE page ou route API
//   5. route.ts  → route API
//   6. page.tsx  → rendu HTML (GET) ou action de formulaire (POST) ; error.tsx si ça plante
//   7. sinon     → page 404

import { createHash } from "node:crypto";
import type { Manifest } from "../build/manifest.js";
import type { ResolvedConfig } from "../config/types.js";
import { createVNode, type Component } from "../core/shared.js";
import { mergeMetadata, type Metadata } from "../render/metadata.js";
import { escapeHtml, renderToString, type RenderContext } from "../render/render.js";
import { getRedirect, isLocalUrl, isNotFound } from "../router/navigation.js";
import { createMatcher, type RouteEntry } from "../router/router.js";
import { buildCsp, checkHost, HSTS, SECURITY_HEADERS } from "../security/headers.js";
import { isCrossSiteHeaders, sameOriginHeaders } from "../security/origin.js";
import { isLimit, RateLimiter } from "../security/rate-limit.js";
import { cleanForm, Shield, tokenTime } from "../security/shield.js";
import { DocumentBuilder } from "./document.js";
import { cacheRule, newNonce, PageCache } from "./page-cache.js";
import { CookieJar } from "../tools/cookies.js";
import { compilePattern, fillPattern, normalizePath } from "../router/patterns.js";
import { robotsTxt, sitemapXml } from "./seo.js";

export type Module = Record<string, any>;

/** Réponse légère interne (texte ou HTML) : bien plus rapide à produire qu'une Response
 *  standard. Convertie en Response seulement là où la plateforme l'exige (fetch). */
export interface LiteResponse {
  lite: true;
  status: number;
  headers: Record<string, string>;
  body: string | null;
  /** En-têtes Set-Cookie (plusieurs possibles) */
  cookies?: string[];
}
export type Out = Response | LiteResponse;
export const isLite = (r: Out): r is LiteResponse => (r as LiteResponse).lite === true;

/** Convertit en Response standard (Cloudflare, Vercel Edge, tests). */
export function toResponse(r: Out): Response {
  if (!isLite(r)) return r;
  const res = new Response(r.body, { status: r.status, headers: r.headers });
  for (const c of r.cookies ?? []) res.headers.append("Set-Cookie", c);
  return res;
}

/** Ajoute des cookies à une réponse du cœur. */
function withCookies(res: Out, cookies: string[]): Out {
  if (cookies.length === 0) return res;
  if (isLite(res)) {
    res.cookies = [...(res.cookies ?? []), ...cookies];
    return res;
  }
  try {
    for (const c of cookies) res.headers.append("Set-Cookie", c);
    return res;
  } catch {
    const copy = new Response(res.body, res);
    for (const c of cookies) copy.headers.append("Set-Cookie", c);
    return copy;
  }
}
type Params = Record<string, string | string[]>;

/** Requête entrante, vue par le cœur. Construite par l'adaptateur de la plateforme. */
export interface Incoming {
  method: string;
  /** URL complète avec le vrai protocole et l'hôte */
  url: URL;
  header(name: string): string | null;
  ip: string;
  https: boolean;
  /** Request standard complète (avec corps). null = corps trop volumineux. */
  request(): Promise<Request | null>;
  /** Request sans corps, construite seulement si le code la lit (pages GET). */
  requestNoBody(): Request;
}

export interface AppOptions {
  getManifest: () => Manifest;
  cfg: ResolvedConfig;
  dev?: boolean;
  /** Charge un module compilé par son nom (ex. "app/blog/[slug]/page"). */
  load: (name: string) => Promise<Module>;
}

/** Données d'une requête partagées entre middleware, action et réponse. */
interface Scope {
  jar: CookieJar | null;
}

export const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const isWrite = (m: string) => m !== "GET" && m !== "HEAD" && m !== "OPTIONS";
const HTML = "text/html; charset=utf-8";
const TEXT = "text/plain; charset=utf-8";
const JSON_TYPE = "application/json; charset=utf-8";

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

/** ETag faible (empreinte SHA-1 native : rapide ; node:crypto existe aussi sur Vercel et
 *  Cloudflare avec la compatibilité Node). */
function etagOf(body: string): string {
  return `W/"${createHash("sha1").update(body).digest("base64url").slice(0, 16)}"`;
}

export function createApp({ getManifest, cfg, dev = false, load }: AppOptions) {
  let match = createMatcher(getManifest().routes);
  const shield = new Shield(cfg, dev);
  const routeLimiter = new RateLimiter();
  const pageCache = new PageCache(cfg.performance.pageCacheSize);
  const doc = new DocumentBuilder(getManifest, cfg, dev);

  /** En-têtes de sécurité ajoutés à toutes les réponses du cœur. */
  function secure(res: Out, inc: Incoming): Out {
    const hsts = !dev && cfg.security.hsts && inc.https;
    if (isLite(res)) {
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers[k] ??= v;
      if (hsts) res.headers["Strict-Transport-Security"] = HSTS;
      return res;
    }
    try {
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!res.headers.has(k)) res.headers.set(k, v);
      if (hsts) res.headers.set("Strict-Transport-Security", HSTS);
      return res;
    } catch {
      // Response aux en-têtes figés (ex. renvoyée par fetch) : on la recopie.
      const copy = new Response(res.body, res);
      return secure(copy, inc);
    }
  }

  const text = (status: number, body: string | null, type = TEXT, headers: Record<string, string> = {}): LiteResponse => ({
    lite: true,
    status,
    headers: { "Content-Type": type, ...headers },
    body,
  });
  const json = (status: number, data: unknown, headers: Record<string, string> = {}) => text(status, JSON.stringify(data), JSON_TYPE, headers);

  /** Contrôles d'entrée. Renvoie une Response d'erreur, ou null si la requête peut continuer. */
  function guard(inc: Incoming): Out | null {
    const method = inc.method.toUpperCase();
    if (inc.url.pathname.length + inc.url.search.length > cfg.server.maxUrlLength) return secure(text(414, "Adresse trop longue"), inc);
    if (!METHODS.includes(method)) return secure(text(405, "Méthode non autorisée"), inc);
    const hostError = checkHost(inc.header("host") ?? inc.url.host, cfg.site.allowedHosts);
    if (hostError) return secure(text(hostError, hostError === 400 ? "Hôte invalide" : "Hôte non autorisé"), inc);
    const v = shield.inspect(method, inc.url.pathname, inc.header("user-agent") ?? "", inc.ip);
    if (!v.ok) return secure(text(v.status, v.message, TEXT, v.retryAfter ? { "Retry-After": String(v.retryAfter) } : {}), inc);
    return null;
  }

  /** Traite une requête (après les fichiers statiques). */
  async function handle(inc: Incoming): Promise<Out> {
    const blocked = guard(inc);
    if (blocked) return blocked;
    const scope: Scope = { jar: null };
    let res: Out;
    try {
      res = await route(inc, scope);
    } catch (err) {
      res = await handleError(err, inc);
    }
    if (scope.jar) res = withCookies(res, scope.jar.headers());
    return secure(configHeaders(res, inc), inc);
  }

  /** En-têtes de lux.config (headers: [{ path, headers }]). */
  function configHeaders(res: Out, inc: Incoming): Out {
    if (cfg.headers.length === 0) return res;
    const path = normalizePath(inc.url.pathname) ?? inc.url.pathname;
    for (const rule of cfg.headers) {
      if (!compilePattern(rule.path).test(path)) continue;
      for (const [k, v] of Object.entries(rule.headers)) {
        if (isLite(res)) res.headers[k] = v;
        else {
          try {
            res.headers.set(k, v);
          } catch {
            res = new Response(res.body, res);
            res.headers.set(k, v);
          }
        }
      }
    }
    return res;
  }

  /** Middleware (app/middleware.ts) : null = continuer. */
  async function runMiddleware(inc: Incoming, scope: Scope): Promise<Out | null> {
    const name = getManifest().middleware;
    if (!name) return null;
    const mod = await load(name);
    const fn = mod.default ?? mod.middleware;
    if (typeof fn !== "function") throw new Error("LUX : app/middleware.ts doit exporter une fonction par défaut");
    const path = normalizePath(inc.url.pathname) ?? inc.url.pathname;
    // matcher facultatif : liste de motifs ("/admin/*"). Comparé à l'adresse normalisée (pas de contournement).
    if (Array.isArray(mod.matcher) && !mod.matcher.some((m: string) => compilePattern(m).test(path))) return null;
    const request = inc.requestNoBody();
    scope.jar ??= new CookieJar(request);
    const out: unknown = await fn({ request, url: inc.url, pathname: path, ip: inc.ip, cookies: scope.jar });
    if (out == null) return null;
    if (!(out instanceof Response)) throw new Error("LUX : middleware doit renvoyer une Response ou rien");
    return out;
  }

  async function route(inc: Incoming, scope: Scope): Promise<Out> {
    const method = inc.method.toUpperCase();
    const pathname = inc.url.pathname;
    const manifest = getManifest();

    // Redirections de lux.config
    if (cfg.redirects.length) {
      const path = normalizePath(pathname) ?? pathname;
      for (const r of cfg.redirects) {
        const params = compilePattern(r.from).test(path);
        if (!params) continue;
        const to = fillPattern(r.to, params) + (r.to.includes("?") ? "" : inc.url.search);
        return { lite: true, status: r.permanent ? 308 : 307, headers: { Location: to }, body: null };
      }
    }

    // SEO automatique (sauf si public/ fournit les siens, servis avant)
    if (method === "GET" && pathname === "/robots.txt") return text(200, robotsTxt(siteUrl(inc)));
    if (method === "GET" && pathname === "/sitemap.xml") {
      return text(200, await sitemapXml(siteUrl(inc), manifest.routes, load), "application/xml; charset=utf-8");
    }
    // Santé du serveur (Docker HEALTHCHECK, Kubernetes, sondes d'hébergeur) : aucune donnée exposée.
    if (pathname === "/_lux/health" && (method === "GET" || method === "HEAD")) {
      return text(200, "ok", TEXT, { "Cache-Control": "no-store" });
    }
    if (pathname.startsWith("/_lux/")) return text(404, "Introuvable");

    const stop = await runMiddleware(inc, scope);
    if (stop) return stop;

    const found = match(pathname);
    if (found?.route.route) return handleApi(inc, found.route, found.params);
    if (found?.route.page) {
      if (method !== "GET" && method !== "HEAD" && method !== "POST") return text(405, "Méthode non autorisée", TEXT, { Allow: "GET, HEAD, POST" });
      try {
        if (method === "POST") return await handleAction(inc, found.route, found.params, scope);
        return await renderPage(inc, found.route, found.params, 200);
      } catch (err) {
        if (getRedirect(err) || isNotFound(err)) throw err;
        return renderErrorPage(inc, err, found.route);
      }
    }
    return renderNotFound(inc);
  }

  /** Page d'erreur (error.tsx la plus proche), affichée dans les layouts de son dossier. */
  async function renderErrorPage(inc: Incoming, err: unknown, route?: RouteEntry): Promise<Out> {
    const ref = Math.random().toString(36).slice(2, 10);
    console.error(`[LUX] Erreur (réf. ${ref}) sur ${inc.url.pathname} :`, err);
    const manifest = getManifest();
    const file = route?.error ?? manifest.rootError;
    if (file) {
      const layouts = route?.error ? route.layouts.slice(0, route.errorDepth ?? 0) : manifest.rootLayout ? [manifest.rootLayout] : [];
      // En production, le visiteur ne voit jamais le détail technique : seulement une référence.
      const error = { message: dev && err instanceof Error ? err.message : "Une erreur est survenue.", reference: ref, stack: dev && err instanceof Error ? err.stack : undefined };
      for (const attempt of [layouts, []]) {
        try {
          return await renderPage(inc, { path: "", segments: [], page: file, layouts: attempt }, {}, 500, undefined, undefined, undefined, { error });
        } catch {
          // Le layout lui-même plante : on réessaie sans layout, puis page de secours.
        }
      }
    }
    return errorFallback(err, ref);
  }

  function errorFallback(err: unknown, ref: string): Out {
    const detail = dev && err instanceof Error ? `<pre>${escapeHtml(err.stack ?? err.message)}</pre>` : "";
    return text(500, `<!doctype html><meta charset="utf-8"><title>Erreur</title><h1>Erreur serveur</h1><p>Référence : ${ref}</p>${detail}`, HTML);
  }

  async function handleError(err: unknown, inc: Incoming): Promise<Out> {
    const redirect = getRedirect(err);
    if (redirect) {
      // Protection contre les redirections ouvertes (phishing).
      if (!redirect.external && !isLocalUrl(redirect.url)) {
        console.error(`[LUX] Redirection externe bloquée vers ${redirect.url} (ajoute { external: true } si c'est voulu)`);
        return text(500, "Redirection refusée");
      }
      return { lite: true, status: redirect.status, headers: { Location: redirect.url }, body: null };
    }
    if (isNotFound(err)) return renderNotFound(inc);
    return renderErrorPage(inc, err);
  }

  function siteUrl(inc: Incoming): string {
    return cfg.site.url ?? `${inc.https ? "https" : "http"}://${inc.header("host") ?? inc.url.host}`;
  }

  /** `export const rateLimit = { max, window }` d'une route ou d'une page. Relâché en dev. */
  function limited(inc: Incoming, route: RouteEntry, mod: Module, asJson = false): Out | null {
    if (dev || !isLimit(mod.rateLimit)) return null;
    const r = routeLimiter.hit(`${route.path}|${inc.ip}`, mod.rateLimit);
    if (r.retryAfter === null) return null;
    const message = `Trop de requêtes, réessaie dans ${r.retryAfter} s.`;
    const headers = { "Retry-After": String(r.retryAfter), "RateLimit-Limit": String(mod.rateLimit.max), "RateLimit-Remaining": "0" };
    // Routes API : JSON, lisible directement par le code qui fait le fetch.
    return asJson ? json(429, { erreur: message }, headers) : text(429, message, TEXT, headers);
  }

  /** Route API : Request standard en entrée, Response standard en sortie. */
  async function handleApi(inc: Incoming, route: RouteEntry, params: Params): Promise<Out> {
    const mod = await load(route.route!);
    const method = inc.method.toUpperCase();
    const handler = mod[method] ?? (method === "HEAD" ? mod.GET : undefined);
    if (typeof handler !== "function") {
      return text(405, "Méthode non autorisée", TEXT, { Allow: METHODS.filter((m) => typeof mod[m] === "function").join(", ") });
    }
    // Anti-CSRF : un autre site ne peut pas écrire via tes routes API (sauf export const cors = true).
    if (isWrite(method) && mod.cors !== true && isCrossSiteHeaders(inc.header, cfg.server.trustProxy)) {
      return json(403, { erreur: "Appel refusé : origine différente." });
    }
    const limit = limited(inc, route, mod, true);
    if (limit) return limit;
    const request = await inc.request();
    if (!request) return json(413, { erreur: "Requête trop volumineuse." });

    const response: unknown = await handler(request, { params });
    if (!(response instanceof Response)) throw new Error(`LUX : ${route.path} ${method} doit renvoyer une Response`);
    return method === "HEAD" ? new Response(null, response) : response;
  }

  /** Action de formulaire (export async function action) : marche même sans JavaScript.
   *  Vérifie l'origine (CSRF), le honeypot, le jeton signé et le délai humain. */
  async function handleAction(inc: Incoming, route: RouteEntry, params: Params, scope: Scope): Promise<Out> {
    const mod = await load(route.page!);
    if (typeof mod.action !== "function") return text(405, "Méthode non autorisée", TEXT, { Allow: "GET, HEAD" });
    if (!sameOriginHeaders(inc.header, cfg.server.trustProxy)) return text(403, "Formulaire refusé : origine inconnue (protection CSRF).");
    const limit = limited(inc, route, mod);
    if (limit) return limit;
    const request = await inc.request();
    if (!request) return text(413, "Requête trop volumineuse");
    const formData = await request.clone().formData().catch(() => new FormData());

    const check = shield.checkForm(formData, inc.url.pathname);
    if (check === "expired") return text(403, "Formulaire expiré : recharge la page et réessaie.");
    if (check === "bot") {
      // On fait comme si tout allait bien : le robot ne sait pas qu'il a été repéré.
      console.warn(`[LUX Shield] Robot bloqué sur ${inc.url.pathname} (${inc.ip})`);
      shield.reportBot(inc.ip);
      return renderPage(inc, route, params, 200, undefined, request);
    }

    scope.jar ??= new CookieJar(request);
    let result: unknown;
    try {
      result = await mod.action({ request, formData: cleanForm(formData), params, cookies: scope.jar });
    } catch (err) {
      // Après un formulaire, une redirection doit être 303 : le navigateur affiche la nouvelle
      // page (GET) au lieu de renvoyer le formulaire une deuxième fois.
      const r = getRedirect(err);
      if (r && (r.status === 307 || r.status === 302)) r.status = 303;
      throw err;
    }
    if (result instanceof Response) return result;
    // Réaffichage (ex. erreur de saisie) : le formulaire garde son heure d'origine signée,
    // pour que l'humain puisse corriger et renvoyer tout de suite.
    return renderPage(inc, route, params, 200, result, request, tokenTime(formData));
  }

  /** Rendu d'une page : la page dans ses layouts, puis le document HTML complet. */
  async function renderPage(
    inc: Incoming,
    route: RouteEntry,
    params: Params,
    status: number,
    actionData?: unknown,
    request?: Request,
    formSince?: string,
    extraProps?: Record<string, unknown>,
    /** Recalcul en arrière-plan d'une page périmée : on ne lit pas le cache. */
    refresh = false,
  ): Promise<Out> {
    const url = inc.url;
    const searchParams = Object.fromEntries(url.searchParams);
    const pathname = url.pathname;
    const manifest = getManifest();
    // La requête standard est donnée aux pages et layouts (en-têtes, cookies…), construite
    // seulement si le code la lit. Si le code lit ses en-têtes, la réponse dépend du
    // visiteur : elle n'est jamais mise en cache.
    const access = { headers: false };
    let tracked: Request | undefined;
    const getRequest = () => (tracked ??= trackHeaders(request ?? inc.requestNoBody(), access));
    const withRequest = <T extends object>(o: T): T & { request: Request } =>
      Object.defineProperty(o, "request", { get: getRequest, enumerable: true }) as T & { request: Request };
    const pageMod = await load(route.page!);
    const headers: Record<string, string> = { "Content-Type": HTML, "Cache-Control": "no-cache" };

    // `export const cache = 60` ou { ttl, stale, tags } → HTML gardé en mémoire (production).
    const rule = cacheRule(pageMod.cache, params);
    const cacheable = !dev && status === 200 && actionData === undefined && rule !== null && inc.method !== "POST";
    const cacheKey = url.pathname + url.search;
    if (cacheable && !refresh) {
      const hit = pageCache.get(cacheKey);
      if (hit) {
        headers["X-Lux-Cache"] = hit.stale ? "STALE" : "HIT";
        if (hit.csp) headers["Content-Security-Policy"] = hit.csp;
        // Page périmée : servie tout de suite, et recalculée en arrière-plan (une seule fois).
        if (hit.stale && pageCache.claimRefresh(cacheKey)) {
          void renderPage(inc, route, params, 200, undefined, undefined, undefined, undefined, true)
            .catch((e) => console.error("[LUX] Recalcul en arrière-plan échoué :", e))
            .finally(() => pageCache.releaseRefresh(cacheKey));
        }
        return htmlResponse(inc, 200, hit.html, headers);
      }
    }

    const css = doc.cssFor([...route.layouts, route.page!]);
    const link = doc.linkHeader(css);
    if (link) headers.Link = link;

    const layoutMods = await Promise.all(route.layouts.map(load));
    const mods = [...layoutMods, pageMod];
    const metas: Metadata[] = [];
    for (const mod of mods) {
      if (typeof mod.generateMetadata === "function") metas.push(await mod.generateMetadata(withRequest({ params, searchParams, pathname })));
      else if (mod.metadata) metas.push(mod.metadata);
    }

    let tree: unknown = createVNode(pageMod.default as Component, withRequest({ params, searchParams, actionData, pathname, ...extraProps }));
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
    if (csp) headers["Content-Security-Policy"] = csp;

    if (cacheable && access.headers) {
      warnOnce(route.page!, `[LUX] ${route.path || route.page} : page en cache qui lit la requête (cookies, en-têtes) → mise en cache annulée pour éviter de montrer la page d'un visiteur à un autre.`);
      headers["X-Lux-Cache"] = "BYPASS";
    } else if (cacheable) {
      pageCache.set(cacheKey, html, nonce, csp, rule);
      headers["X-Lux-Cache"] = "MISS";
    }
    return htmlResponse(inc, status, html, headers);
  }

  /** Réponse HTML avec ETag (304 si la page n'a pas changé). */
  function htmlResponse(inc: Incoming, status: number, html: string, headers: Record<string, string>): LiteResponse {
    if (status === 200) {
      const etag = etagOf(html);
      headers.ETag = etag;
      if (inc.header("if-none-match") === etag) return { lite: true, status: 304, headers, body: null };
    }
    return { lite: true, status, headers, body: inc.method === "HEAD" ? null : html };
  }

  async function renderNotFound(inc: Incoming): Promise<Out> {
    const manifest = getManifest();
    if (!manifest.notFound) {
      return text(404, '<!doctype html><meta charset="utf-8"><title>404</title><h1>404 — Page introuvable</h1>', HTML);
    }
    // La page 404 utilise le layout racine s'il existe.
    const layouts = manifest.rootLayout ? [manifest.rootLayout] : [];
    return renderPage(inc, { path: "", segments: [], page: manifest.notFound, layouts }, {}, 404);
  }

  return {
    guard,
    handle,
    /** Après une recompilation (dev) : routes, cache et CSS rechargés. */
    reset() {
      match = createMatcher(getManifest().routes);
      pageCache.clear();
      doc.reset();
    },
    /** Point d'entrée « fetch » standard (Cloudflare Workers, Vercel Edge, tests). */
    async fetch(request: Request, info: { ip: string; https?: boolean }): Promise<Response> {
      return toResponse(await handle(fromRequest(request, info, cfg.server.maxBodySize)));
    },
  };
}

export type LuxApp = ReturnType<typeof createApp>;

/** Construit une requête entrante à partir d'une Request standard. */
export function fromRequest(request: Request, info: { ip: string; https?: boolean }, maxBody: number): Incoming {
  const url = new URL(request.url);
  return {
    method: request.method,
    url,
    header: (n) => request.headers.get(n),
    ip: info.ip,
    https: info.https ?? url.protocol === "https:",
    async request() {
      return Number(request.headers.get("content-length")) > maxBody ? null : request;
    },
    requestNoBody: () => request,
  };
}
