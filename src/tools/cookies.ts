// Cookies : outils FACULTATIFS. LUX ne pose jamais de cookie de lui-même ;
// le développeur décide quoi stocker. Ces outils ajoutent seulement des réglages
// sûrs par défaut et, si besoin, la signature (anti-modification) ou le chiffrement.
//
//   import { cookies } from "@toufatech/lux/cookies";
//
//   // Dans une action de formulaire : `cookies` est fourni directement.
//   export async function action({ cookies }) { cookies.set("theme", "sombre"); }
//
//   // Dans une route API :
//   export function GET(request) {
//     const jar = cookies(request);
//     jar.set("vu", "1", { maxAge: 3600 });
//     return jar.apply(Response.json({ ok: true }));
//   }

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { keyFor, sameText, sign } from "./secret.js";

export interface CookieOptions {
  /** Durée de vie en secondes (sinon : cookie de session, effacé à la fermeture du navigateur) */
  maxAge?: number;
  expires?: Date;
  /** Défaut : "/" */
  path?: string;
  domain?: string;
  /** Défaut : true en HTTPS (Safari refuse un cookie Secure en http://localhost) */
  secure?: boolean;
  /** Défaut : true (le JavaScript de la page ne peut pas le lire : protège contre le vol par XSS) */
  httpOnly?: boolean;
  /** Défaut : "Lax" (protège contre la plupart des attaques CSRF) */
  sameSite?: "Strict" | "Lax" | "None";
  /** Cookie partitionné (CHIPS) pour les contextes tiers */
  partitioned?: boolean;
}

// Nom de cookie autorisé par la norme (RFC 6265) : lettres, chiffres et quelques signes.
const NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/** Lit l'en-tête Cookie en objet { nom: valeur }. */
export function parseCookies(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = Object.create(null);
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const name = part.slice(0, i).trim();
    if (!NAME.test(name) || name in out) continue; // le premier gagne (comme les navigateurs)
    let value = part.slice(i + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    try {
      out[name] = decodeURIComponent(value);
    } catch {
      out[name] = value;
    }
  }
  return out;
}

/** Fabrique un en-tête Set-Cookie, avec des valeurs sûres par défaut. */
export function serializeCookie(name: string, value: string, opts: CookieOptions & { secure: boolean }): string {
  if (!NAME.test(name)) throw new Error(`LUX cookies : nom invalide « ${name} »`);
  const o = { path: "/", httpOnly: true, sameSite: "Lax" as const, ...opts };
  // Préfixes de sécurité imposés par les navigateurs : on les respecte pour éviter un cookie ignoré en silence.
  if (name.startsWith("__Host-")) {
    if (!o.secure || o.domain || o.path !== "/") throw new Error(`LUX cookies : ${name} exige secure, path "/" et aucun domain (HTTPS seulement)`);
  } else if (name.startsWith("__Secure-") && !o.secure) {
    throw new Error(`LUX cookies : ${name} exige HTTPS (secure)`);
  }
  if (o.sameSite === "None" && !o.secure) throw new Error("LUX cookies : sameSite \"None\" exige secure (HTTPS)");
  let s = `${name}=${encodeURIComponent(value)}; Path=${o.path}`;
  if (o.maxAge !== undefined) s += `; Max-Age=${Math.floor(o.maxAge)}`;
  if (o.expires) s += `; Expires=${o.expires.toUTCString()}`;
  if (o.domain) s += `; Domain=${o.domain}`;
  if (o.secure) s += "; Secure";
  if (o.httpOnly) s += "; HttpOnly";
  s += `; SameSite=${o.sameSite}`;
  if (o.partitioned) s += "; Partitioned";
  return s;
}

/** Cookies d'une requête, et ceux à envoyer avec la réponse. */
export class CookieJar {
  private incoming: Record<string, string>;
  private outgoing = new Map<string, string>();
  private https: boolean;

  constructor(request: Request | { headers: Headers; url: string }) {
    this.incoming = parseCookies(request.headers.get("cookie"));
    this.https = new URL(request.url).protocol === "https:";
  }

  /** Valeur d'un cookie reçu (ou modifié pendant cette requête). */
  get(name: string): string | undefined {
    return this.incoming[name];
  }
  /** Tous les cookies reçus. */
  all(): Record<string, string> {
    return { ...this.incoming };
  }
  has(name: string): boolean {
    return name in this.incoming;
  }

  set(name: string, value: string, opts: CookieOptions = {}): this {
    this.outgoing.set(name, serializeCookie(name, value, { secure: this.https, ...opts }));
    this.incoming[name] = value;
    return this;
  }

  delete(name: string, opts: Pick<CookieOptions, "path" | "domain"> = {}): this {
    this.outgoing.set(name, serializeCookie(name, "", { secure: this.https, ...opts, maxAge: 0, expires: new Date(0) }));
    delete this.incoming[name];
    return this;
  }

  /** Cookie signé : lisible, mais toute modification par le visiteur est détectée. */
  setSigned(name: string, value: string, opts: CookieOptions = {}): this {
    return this.set(name, `${value}.${sign(`cookie:${name}`, value)}`, opts);
  }
  /** Valeur d'un cookie signé, ou undefined s'il a été modifié. */
  getSigned(name: string): string | undefined {
    const raw = this.incoming[name];
    const i = raw?.lastIndexOf(".") ?? -1;
    if (!raw || i < 1) return undefined;
    const value = raw.slice(0, i);
    return sameText(raw.slice(i + 1), sign(`cookie:${name}`, value)) ? value : undefined;
  }

  /** Cookie chiffré (AES-256-GCM) : illisible ET non modifiable par le visiteur. */
  setEncrypted(name: string, value: string, opts: CookieOptions = {}): this {
    return this.set(name, encrypt(`cookie:${name}`, value), opts);
  }
  getEncrypted(name: string): string | undefined {
    const raw = this.incoming[name];
    return raw ? decrypt(`cookie:${name}`, raw) : undefined;
  }

  /** En-têtes Set-Cookie à envoyer. */
  headers(): string[] {
    return [...this.outgoing.values()];
  }

  /** Ajoute les cookies à une réponse et la renvoie. */
  apply(response: Response): Response {
    if (this.outgoing.size === 0) return response;
    try {
      for (const c of this.outgoing.values()) response.headers.append("Set-Cookie", c);
      return response;
    } catch {
      // Réponse aux en-têtes figés (ex. Response.redirect) : on la recopie.
      const copy = new Response(response.body, response);
      for (const c of this.outgoing.values()) copy.headers.append("Set-Cookie", c);
      return copy;
    }
  }
}

/** Cookies d'une requête (routes API, pages). */
export function cookies(request: Request): CookieJar {
  return new CookieJar(request);
}

// --- Chiffrement (partagé avec les sessions) ---

/** Chiffre un texte : iv (12 octets) + étiquette (16) + données, en base64url. */
export function encrypt(purpose: string, text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keyFor(purpose), iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64url");
}

/** Déchiffre, ou undefined si la valeur a été modifiée ou vient d'un autre secret. */
export function decrypt(purpose: string, value: string): string | undefined {
  try {
    const buf = Buffer.from(value, "base64url");
    if (buf.length < 29) return undefined;
    const d = createDecipheriv("aes-256-gcm", keyFor(purpose), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return undefined;
  }
}
