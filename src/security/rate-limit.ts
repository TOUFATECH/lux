// Limiteur de débit par clé (IP, route…), à fenêtre fixe, mémoire bornée.
// Utilisé par le bouclier (limites globales) et par `export const rateLimit` des routes.

import type { Limit } from "../config/types.js";

export type { Limit as RateLimit };

export class RateLimiter {
  private buckets = new Map<string, { count: number; reset: number }>();

  /** Compte une requête. retryAfter = null si elle passe, sinon secondes à attendre. */
  hit(key: string, limit: Limit): { remaining: number; retryAfter: number | null } {
    const now = Date.now();
    const b0 = this.buckets;
    // Ménage, puis plafond dur : mémoire bornée même face à des millions d'IP.
    if (b0.size > 10_000) for (const [k, b] of b0) if (b.reset < now) b0.delete(k);
    while (b0.size > 100_000) b0.delete(b0.keys().next().value!);

    let b = b0.get(key);
    if (!b || b.reset < now) {
      b = { count: 0, reset: now + limit.window * 1000 };
      b0.set(key, b);
    }
    b.count++;
    if (b.count > limit.max) return { remaining: 0, retryAfter: Math.ceil((b.reset - now) / 1000) };
    return { remaining: limit.max - b.count, retryAfter: null };
  }
}

/** Vrai si la valeur est une limite valide { max, window }. */
export const isLimit = (v: unknown): v is Limit =>
  typeof v === "object" && v !== null && Number((v as any).max) > 0 && Number((v as any).window) > 0;
