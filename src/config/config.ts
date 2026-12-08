// Réglages de LUX : un seul endroit, typé, avec des valeurs sûres par défaut.
//
// Ordre de priorité (le plus fort en premier) :
//   1. variables d'environnement (LUX_SITE_URL, PORT…) — pour la production
//   2. lux.config.ts à la racine du projet            — pour le projet
//   3. valeurs par défaut ci-dessous                   — sûres et rapides
//
// Le secret de signature (LUX_SECRET) ne se met JAMAIS dans lux.config.ts
// (ce fichier part sur GitHub) : uniquement dans .env ou l'hébergeur.

import { randomBytes } from "node:crypto";
import type { Limit, LuxConfig, ResolvedConfig } from "./types.js";

export type { Limit, LuxConfig, ResolvedConfig } from "./types.js";
export { defineConfig } from "./types.js";

const DEFAULTS: Omit<ResolvedConfig, "security"> & { security: Omit<ResolvedConfig["security"], "secret" | "secretFromEnv"> } = {
  site: { url: null, lang: "fr", allowedHosts: [] },
  server: { port: 3000, host: null, trustProxy: false, maxBodySize: 10 * 1024 * 1024, maxUrlLength: 8 * 1024 },
  security: {
    shield: true,
    rateLimit: { max: 600, window: 60 },
    writeRateLimit: { max: 60, window: 60 },
    banAfter: 5,
    banDuration: 3600,
    csp: {},
    hsts: true,
    formMinDelay: 1500, // un humain met plus d'1,5 s à remplir un formulaire
    formMaxAge: 2 * 60 * 60_000, // jeton de formulaire valable 2 h
  },
  performance: { prefetch: "prerender", inlineCss: 10_240, pageCacheSize: 500 },
  images: { widths: [320, 480, 640, 768, 1024, 1280, 1600, 1920], formats: ["avif", "webp"], quality: 75 },
  // Safari 15+ (iPhone iOS 15, 2021), Firefox 78+, Chrome/Edge 88+
  build: { browsers: ["es2020", "safari15", "firefox78", "chrome88", "edge88"], sourcemap: false },
  redirects: [],
  headers: [],
};

// Un seul secret aléatoire par processus si LUX_SECRET n'est pas défini.
// Créé à la première demande (Cloudflare interdit le hasard au chargement du module).
let randomSecret: string | undefined;
export const fallbackSecret = () => (randomSecret ??= randomBytes(32).toString("hex"));

const env = (k: string) => (process.env[k] === undefined || process.env[k] === "" ? undefined : process.env[k]);
const off = (k: string) => env(k) === "off" || env(k) === "0" || env(k) === "false";
const num = (k: string) => (env(k) !== undefined && Number.isFinite(Number(env(k))) ? Number(env(k)) : undefined);

/** Fusionne défauts + lux.config + variables d'environnement, et vérifie les valeurs. */
export function resolveConfig(user: LuxConfig = {}): ResolvedConfig {
  const d = DEFAULTS;
  const u = user;
  const prefetch = (env("LUX_PREFETCH") ?? u.performance?.prefetch ?? d.performance.prefetch) as ResolvedConfig["performance"]["prefetch"];
  const cfg: ResolvedConfig = {
    site: {
      url: (env("LUX_SITE_URL") ?? u.site?.url ?? d.site.url)?.replace(/\/$/, "") ?? null,
      lang: u.site?.lang ?? d.site.lang,
      allowedHosts: (env("LUX_ALLOWED_HOSTS")?.split(",") ?? u.site?.allowedHosts ?? d.site.allowedHosts)
        .map((h: string) => h.trim().toLowerCase())
        .filter(Boolean),
    },
    server: {
      port: num("PORT") ?? u.server?.port ?? d.server.port,
      host: env("HOST") ?? u.server?.host ?? d.server.host,
      trustProxy: env("LUX_TRUST_PROXY") !== undefined ? env("LUX_TRUST_PROXY") === "1" : (u.server?.trustProxy ?? d.server.trustProxy),
      maxBodySize: u.server?.maxBodySize ?? d.server.maxBodySize,
      maxUrlLength: d.server.maxUrlLength,
    },
    security: {
      ...d.security,
      shield: off("LUX_SHIELD") ? false : (u.security?.shield ?? d.security.shield),
      secret: env("LUX_SECRET") ?? fallbackSecret(),
      secretFromEnv: env("LUX_SECRET") !== undefined,
      rateLimit: num("LUX_RATE_LIMIT") ? { max: num("LUX_RATE_LIMIT")!, window: 60 } : (u.security?.rateLimit ?? d.security.rateLimit),
      writeRateLimit: u.security?.writeRateLimit ?? d.security.writeRateLimit,
      banAfter: u.security?.banAfter ?? d.security.banAfter,
      banDuration: u.security?.banDuration ?? d.security.banDuration,
      csp: off("LUX_CSP") ? false : (u.security?.csp ?? d.security.csp),
      hsts: u.security?.hsts ?? d.security.hsts,
      formMinDelay: u.security?.formMinDelay ?? d.security.formMinDelay,
    },
    performance: {
      prefetch,
      inlineCss: off("LUX_INLINE_CSS") ? 0 : (u.performance?.inlineCss ?? d.performance.inlineCss),
      pageCacheSize: u.performance?.pageCacheSize ?? d.performance.pageCacheSize,
    },
    images: {
      widths: [...new Set(u.images?.widths ?? d.images.widths)].sort((a, b) => a - b),
      formats: u.images?.formats ?? d.images.formats,
      quality: u.images?.quality ?? d.images.quality,
      loader: u.images?.loader,
    },
    build: {
      browsers: u.build?.browsers ?? d.build.browsers,
      sourcemap: u.build?.sourcemap ?? d.build.sourcemap,
    },
    redirects: u.redirects ?? [],
    headers: u.headers ?? [],
  };
  validate(cfg);
  return cfg;
}

// Refuse les réglages incohérents avec un message clair, plutôt qu'un bug plus tard.
function validate(c: ResolvedConfig) {
  const fail = (m: string) => {
    throw new Error(`LUX réglages : ${m}`);
  };
  if (c.site.url && !/^https?:\/\/[^/\s]+$/.test(c.site.url)) fail(`site.url doit ressembler à "https://mon-site.com" (reçu « ${c.site.url} »)`);
  if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(c.site.lang)) fail(`site.lang invalide (« ${c.site.lang} »), ex. "fr"`);
  if (!Number.isInteger(c.server.port) || c.server.port < 0 || c.server.port > 65535) fail(`port invalide (${c.server.port})`);
  if (!["prerender", "prefetch", "off"].includes(c.performance.prefetch)) fail(`performance.prefetch : "prerender", "prefetch" ou "off"`);
  for (const [name, l] of [["rateLimit", c.security.rateLimit], ["writeRateLimit", c.security.writeRateLimit]] as const) {
    if (!(l.max > 0 && l.window > 0)) fail(`security.${name} doit avoir max > 0 et window > 0`);
  }
  if (!(Number.isInteger(c.security.formMinDelay) && c.security.formMinDelay >= 0 && c.security.formMinDelay <= 60_000)) fail("security.formMinDelay : entre 0 et 60000 ms");
  const w = c.images.widths;
  if (!w.length || w.length > 20 || w.some((x) => !Number.isInteger(x) || x < 16 || x > 4096)) fail("images.widths : 1 à 20 largeurs entières entre 16 et 4096");
  if (!(c.images.quality >= 30 && c.images.quality <= 95)) fail("images.quality doit être entre 30 et 95");
  if (c.images.formats.some((f) => f !== "avif" && f !== "webp")) fail('images.formats : "avif" et/ou "webp"');
  if (c.security.secretFromEnv && c.security.secret.length < 32) fail("LUX_SECRET doit faire au moins 32 caractères");
  for (const r of c.redirects) {
    if (!r.from?.startsWith("/") || typeof r.to !== "string") fail(`redirects : « from » doit commencer par / et « to » être une adresse (${JSON.stringify(r)})`);
  }
  for (const h of c.headers) {
    if (!h.path?.startsWith("/") || typeof h.headers !== "object") fail(`headers : { path: "/…", headers: { … } } attendu`);
    for (const k of Object.keys(h.headers)) if (!/^[A-Za-z0-9-]+$/.test(k)) fail(`headers : nom d'en-tête invalide « ${k} »`);
  }
}
