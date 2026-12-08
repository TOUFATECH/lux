// Types des réglages de LUX (sans dépendance : utilisables dans lux.config.ts).
// La fusion et la vérification des valeurs sont dans config.ts.

export type Limit = { /** requêtes… */ max: number; /** …par fenêtre de N secondes */ window: number };

/** Ce que tu peux écrire dans lux.config.ts (tout est facultatif). */
export interface LuxConfig {
  site?: {
    /** Adresse publique, ex. "https://toufatech.com" (sitemap, robots, liens absolus) */
    url?: string;
    /** Langue par défaut des pages (attribut lang) */
    lang?: string;
    /** Domaines acceptés. Toute autre valeur d'en-tête Host est refusée. */
    allowedHosts?: string[];
  };
  server?: {
    port?: number;
    host?: string;
    /** Derrière Cloudflare / Nginx : lire la vraie IP et le HTTPS dans les en-têtes du proxy. */
    trustProxy?: boolean;
    /** Taille maximale d'un envoi, en octets (défaut 10 Mo) */
    maxBodySize?: number;
  };
  security?: {
    /** Bouclier anti-bot (honeypot, scanners, bannissement). Défaut : true */
    shield?: boolean;
    /** Limite globale par IP. Défaut : 600 requêtes / 60 s */
    rateLimit?: Limit;
    /** Limite des envois POST/PUT/PATCH/DELETE par IP. Défaut : 60 / 60 s */
    writeRateLimit?: Limit;
    /** Nombre de comportements suspects avant bannissement (défaut 5 en 10 min) */
    banAfter?: number;
    /** Durée du bannissement en secondes (défaut 3600) */
    banDuration?: number;
    /** Ajouts à la CSP par défaut, ou false pour la désactiver (déconseillé) */
    csp?: Record<string, string> | false;
    /** HSTS (forcer HTTPS) quand le site est servi en HTTPS. Défaut : true */
    hsts?: boolean;
    /** Délai minimal (ms) avant l'envoi d'un formulaire : plus rapide = robot. Défaut 1500.
     *  Pour un formulaire en un clic : <form method="post" lux-delay={0}>. */
    formMinDelay?: number;
  };
  performance?: {
    /** Navigation instantanée : "prerender" (défaut), "prefetch" ou "off" */
    prefetch?: "prerender" | "prefetch" | "off";
    /** CSS inclus dans la page en dessous de cette taille (octets). 0 = jamais. Défaut 10 240 */
    inlineCss?: number;
    /** Nombre maximum de pages gardées en cache mémoire. Défaut 500 */
    pageCacheSize?: number;
  };
  images?: {
    /** Largeurs générées par <Image> (les seules autorisées). */
    widths?: number[];
    /** Formats modernes proposés en plus du format d'origine. Défaut : ["avif", "webp"] */
    formats?: ("avif" | "webp")[];
    /** Qualité 30–95. Défaut : 75 */
    quality?: number;
    /** Qui optimise les images : "lux" (Node), "vercel", "cloudflare" (Image Transformations
     *  activées sur la zone), "none". Défaut : selon la cible de déploiement. */
    loader?: "lux" | "vercel" | "cloudflare" | "none";
  };
  /** Redirections, ex. { from: "/ancien-blog/:slug", to: "/blog/:slug", permanent: true }.
   *  « :nom » reprend un morceau d'adresse, « * » le reste. */
  redirects?: Redirect[];
  /** En-têtes ajoutés aux réponses, ex. { path: "/api/*", headers: { "Access-Control-Allow-Origin": "*" } } */
  headers?: { path: string; headers: Record<string, string> }[];
  build?: {
    /** Navigateurs visés par le JS des îlots */
    browsers?: string[];
    /** Cartes de sources en production (débogage). Défaut : false */
    sourcemap?: boolean;
  };
}

export interface Redirect {
  from: string;
  to: string;
  /** 308 (définitive, mémorisée par Google) au lieu de 307 */
  permanent?: boolean;
}

/** Réglages complets, après fusion (utilisés par le framework). */
export interface ResolvedConfig {
  site: { url: string | null; lang: string; allowedHosts: string[] };
  server: { port: number; host: string | null; trustProxy: boolean; maxBodySize: number; maxUrlLength: number };
  security: {
    shield: boolean;
    secret: string;
    secretFromEnv: boolean;
    rateLimit: Limit;
    writeRateLimit: Limit;
    banAfter: number;
    banDuration: number;
    csp: Record<string, string> | false;
    hsts: boolean;
    formMinDelay: number;
    formMaxAge: number;
  };
  performance: { prefetch: "prerender" | "prefetch" | "off"; inlineCss: number; pageCacheSize: number };
  images: { widths: number[]; formats: ("avif" | "webp")[]; quality: number; loader?: "lux" | "vercel" | "cloudflare" | "none" };
  build: { browsers: string[]; sourcemap: boolean };
  redirects: Redirect[];
  headers: { path: string; headers: Record<string, string> }[];
}

/** Aide à l'autocomplétion dans lux.config.ts : export default defineConfig({ … }) */
export function defineConfig(config: LuxConfig): LuxConfig {
  return config;
}
