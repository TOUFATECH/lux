// Connexion des utilisateurs : sessions chiffrées et mots de passe.
// Aucune base de données imposée : tu ranges tes utilisateurs où tu veux
// (Supabase, MySQL, fichier…) ; LUX s'occupe de la partie délicate.
//
//   import { hashPassword, verifyPassword, startSession, getSession, endSession, requireSession } from "@toufatech/lux/auth";
//
//   // Inscription : on ne stocke JAMAIS le mot de passe, seulement son empreinte.
//   const empreinte = await hashPassword(motDePasse);
//
//   // Connexion (action de formulaire) :
//   export async function action({ formData, cookies }) {
//     const user = await trouverUtilisateur(formData.get("email"));
//     if (!user || !(await verifyPassword(String(formData.get("mdp")), user.empreinte))) return { erreur: "Identifiants incorrects" };
//     startSession(cookies, { id: user.id, role: user.role });
//     redirect("/compte");
//   }
//
//   // Page réservée :
//   export default async function Compte({ request }) {
//     const session = requireSession(request);   // sinon → /connexion
//     ...
//   }

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { redirect } from "../router/navigation.js";
import { CookieJar, decrypt, encrypt, type CookieOptions } from "./cookies.js";

// --- Mots de passe : scrypt (recommandé par l'OWASP), sel aléatoire par mot de passe ---

// Paramètres OWASP « N=2^14, r=8, p=5 » : ~16 Mo de mémoire par calcul, résistant aux cartes graphiques.
const N = 16384, R = 8, P = 5, KEYLEN = 32;
const MAX_PASSWORD = 1024; // évite qu'un mot de passe géant bloque le serveur

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((ok, ko) =>
    scrypt(password.normalize("NFKC"), salt, KEYLEN, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? ko(e) : ok(k))),
  );
}

/** Empreinte d'un mot de passe, à stocker en base : "scrypt$16384$8$5$sel$empreinte". */
export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== "string" || password.length === 0) throw new Error("LUX auth : mot de passe vide");
  if (password.length > MAX_PASSWORD) throw new Error("LUX auth : mot de passe trop long");
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

/** Vérifie un mot de passe contre son empreinte (comparaison en temps constant). */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (typeof password !== "string" || password.length === 0 || password.length > MAX_PASSWORD) return false;
  const [algo, n, r, p, salt, hash] = String(stored).split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const key = await derive(password, Buffer.from(salt, "base64url"), Number(n), Number(r), Number(p)).catch(() => null);
  return !!key && key.length === expected.length && timingSafeEqual(key, expected);
}

/** Faut-il recalculer l'empreinte (paramètres plus forts depuis) ? À appeler après une connexion réussie. */
export function needsRehash(stored: string): boolean {
  const [algo, n, r, p] = String(stored).split("$");
  return algo !== "scrypt" || Number(n) < N || Number(r) < R || Number(p) < P;
}

// --- Sessions : cookie chiffré (AES-256-GCM), illisible et infalsifiable ---

export interface SessionOptions {
  /** Nom du cookie. Défaut : "lux_session" */
  cookie?: string;
  /** Durée en secondes. Défaut : 7 jours */
  maxAge?: number;
  /** Réglages du cookie (sameSite, domain…) */
  cookieOptions?: CookieOptions;
}

interface Stored<T> {
  d: T;
  /** expiration (ms) */
  e: number;
  /** création (ms) */
  c: number;
}

const DEFAULT_COOKIE = "lux_session";
const WEEK = 7 * 24 * 3600;
const PURPOSE = "session";

/** Ouvre une session (après une connexion réussie). Les données restent côté visiteur, chiffrées :
 *  n'y mets que l'essentiel (id, rôle), pas d'informations sensibles volumineuses (4 Ko maximum). */
export function startSession<T extends object>(jar: CookieJar, data: T, opts: SessionOptions = {}): void {
  const maxAge = opts.maxAge ?? WEEK;
  const now = Date.now();
  const value = encrypt(PURPOSE, JSON.stringify({ d: data, e: now + maxAge * 1000, c: now } satisfies Stored<T>));
  if (value.length > 3800) throw new Error("LUX auth : données de session trop volumineuses (garde seulement l'identifiant et le rôle)");
  jar.set(opts.cookie ?? DEFAULT_COOKIE, value, { maxAge, ...opts.cookieOptions });
}

/** Données de la session, ou null (absente, expirée ou falsifiée). */
export function getSession<T = Record<string, unknown>>(source: Request | CookieJar, opts: SessionOptions = {}): T | null {
  const jar = source instanceof CookieJar ? source : new CookieJar(source);
  const raw = jar.get(opts.cookie ?? DEFAULT_COOKIE);
  if (!raw) return null;
  const text = decrypt(PURPOSE, raw);
  if (!text) return null;
  try {
    const s = JSON.parse(text) as Stored<T>;
    return s.e > Date.now() ? s.d : null;
  } catch {
    return null;
  }
}

/** Ferme la session (déconnexion). */
export function endSession(jar: CookieJar, opts: SessionOptions = {}): void {
  jar.delete(opts.cookie ?? DEFAULT_COOKIE, { path: opts.cookieOptions?.path, domain: opts.cookieOptions?.domain });
}

/** Session obligatoire : sinon redirection vers la page de connexion (avec retour prévu). */
export function requireSession<T = Record<string, unknown>>(
  request: Request,
  opts: SessionOptions & { loginUrl?: string; check?: (s: T) => boolean } = {},
): T {
  const s = getSession<T>(request, opts);
  if (!s || (opts.check && !opts.check(s))) {
    const url = new URL(request.url);
    const retour = encodeURIComponent(url.pathname + url.search);
    redirect(`${opts.loginUrl ?? "/connexion"}?retour=${retour}`);
  }
  return s as T;
}

/** Adresse de retour après connexion, sans risque de redirection vers un autre site. */
export function safeReturnTo(value: unknown, fallback = "/"): string {
  const v = typeof value === "string" ? value : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : fallback;
}
