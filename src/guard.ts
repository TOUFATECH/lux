// Protections intégrées de LUX (absentes de Next.js par défaut).
//  - Limite de requêtes par adresse IP : export const rateLimit = { max: 10, window: 60 }
//  - Vérification d'origine (anti-CSRF) sur les actions de formulaire

import type { IncomingMessage } from "node:http";

import type { RateLimit } from "./shared.js";

const buckets = new Map<string, { count: number; reset: number }>();

/** Adresse IP du visiteur. Derrière un proxy (Cloudflare, Nginx), mettre LUX_TRUST_PROXY=1. */
export function clientIp(req: IncomingMessage): string {
  if (process.env.LUX_TRUST_PROXY === "1") {
    const cf = req.headers["cf-connecting-ip"];
    if (typeof cf === "string") return cf;
    const xff = req.headers["x-forwarded-for"];
    if (typeof xff === "string") return xff.split(",")[0].trim();
  }
  return req.socket.remoteAddress ?? "inconnue";
}

/** Renvoie null si la requête passe, sinon le nombre de secondes à attendre. */
export function checkRateLimit(key: string, limit: RateLimit): { remaining: number; retryAfter: number | null } {
  const now = Date.now();
  // Ménage pour ne pas grossir indéfiniment en mémoire.
  if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k);
  // Plafond dur : la mémoire reste bornée même avec des millions d'IP différentes.
  while (buckets.size > 100_000) buckets.delete(buckets.keys().next().value!);
  let b = buckets.get(key);
  if (!b || b.reset < now) {
    b = { count: 0, reset: now + limit.window * 1000 };
    buckets.set(key, b);
  }
  b.count++;
  if (b.count > limit.max) return { remaining: 0, retryAfter: Math.ceil((b.reset - now) / 1000) };
  return { remaining: limit.max - b.count, retryAfter: null };
}

/** Vérifie qu'un formulaire envoyé vient bien de ce site (protection CSRF). */
export function sameOrigin(req: IncomingMessage): boolean {
  const trust = process.env.LUX_TRUST_PROXY === "1";
  const host = (trust && req.headers["x-forwarded-host"]) || req.headers.host;
  const source = req.headers.origin ?? req.headers.referer;
  if (!host || typeof source !== "string") return false;
  try {
    return new URL(source).host === host;
  } catch {
    return false;
  }
}

export const isRateLimit = (v: unknown): v is RateLimit =>
  typeof v === "object" && v !== null && Number((v as any).max) > 0 && Number((v as any).window) > 0;
