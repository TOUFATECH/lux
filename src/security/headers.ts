// En-têtes de sécurité HTTP, politique CSP et contrôle de l'en-tête Host.

import type { ResolvedConfig } from "../config/config.js";

/** Ajoutés à toutes les réponses. */
export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-site",
  "X-DNS-Prefetch-Control": "off",
};

/** HSTS : force HTTPS pendant un an. */
export const HSTS = "max-age=31536000; includeSubDomains";

// CSP par défaut : bloque les scripts injectés. {nonce} est remplacé à chaque requête.
const DEFAULT_CSP: Record<string, string> = {
  "default-src": "'self'",
  "script-src": "'self' 'nonce-{nonce}'",
  "style-src": "'self' 'unsafe-inline'",
  "img-src": "'self' data: https:",
  "font-src": "'self' data:",
  "media-src": "'self' blob: https:",
  "connect-src": "'self'",
  "frame-ancestors": "'self'",
  "base-uri": "'self'",
  "form-action": "'self'",
  "object-src": "'none'",
};

// Vitesse : la CSP d'une page est assemblée une fois, puis seul le nonce est remplacé.
const cspCache = new WeakMap<object, string>();

/** Assemble la CSP : défaut LUX + lux.config (security.csp) + `export const csp` des layouts et de la page. */
export function buildCsp(cfg: ResolvedConfig, mods: Record<string, any>[], nonce: string): string {
  return cspTemplate(cfg, mods).split("{nonce}").join(nonce);
}

function cspTemplate(cfg: ResolvedConfig, mods: Record<string, any>[]): string {
  // Clé : le module de la page (ses layouts sont toujours les mêmes pour une page donnée).
  const page = mods[mods.length - 1];
  const hit = page ? cspCache.get(page) : undefined;
  if (hit !== undefined) return hit;
  const t = assembleCsp(cfg, mods);
  if (page) cspCache.set(page, t);
  return t;
}

function assembleCsp(cfg: ResolvedConfig, mods: Record<string, any>[]): string {
  if (cfg.security.csp === false) return "";
  const directives: Record<string, string> = { ...DEFAULT_CSP, ...cfg.security.csp };
  for (const mod of mods) {
    if (mod.csp === false) return "";
    if (mod.csp && typeof mod.csp === "object") Object.assign(directives, mod.csp);
  }
  return Object.entries(directives)
    .map(([k, v]) => `${k} ${v}`.trim())
    .join("; ");
}

// Nom de domaine ou IP, port facultatif : tout le reste est une tentative d'injection.
const VALID_HOST = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*(:\d{1,5})?$|^\[[0-9a-f:.]+\](:\d{1,5})?$/i;

/** Vérifie l'en-tête Host. null = accepté, sinon le code d'erreur à renvoyer. */
export function checkHost(host: string, allowed: string[]): 400 | 421 | null {
  if (!VALID_HOST.test(host)) return 400;
  if (allowed.length && !allowed.includes(host.toLowerCase().replace(/:\d+$/, ""))) return 421;
  return null;
}

/** Alertes de configuration affichées au démarrage en production. */
export function productionWarnings(cfg: ResolvedConfig): string[] {
  const w: string[] = [];
  if (!cfg.security.secretFromEnv) w.push("LUX_SECRET non défini : les jetons de formulaire changent à chaque redémarrage. Mets une clé de 32+ caractères dans .env.");
  if (!cfg.site.url) w.push("site.url (ou LUX_SITE_URL) non défini : le sitemap utilisera l'hôte de la requête.");
  if (!cfg.site.allowedHosts.length) w.push("site.allowedHosts (ou LUX_ALLOWED_HOSTS) non défini : conseillé, ex. [\"toufatech.com\", \"www.toufatech.com\"].");
  if (!cfg.security.shield) w.push("Bouclier anti-bot DÉSACTIVÉ (security.shield = false).");
  if (cfg.security.csp === false) w.push("CSP DÉSACTIVÉE : la protection anti-XSS n'est plus active.");
  return w;
}
