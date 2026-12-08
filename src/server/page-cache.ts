// Cache des pages HTML en mémoire.
//   export const cache = 60;                                   → 60 s
//   export const cache = { ttl: 60, stale: 3600, tags: ["produits"] };
//     ttl   : page servie telle quelle pendant 60 s
//     stale : ensuite, encore servie jusqu'à 1 h PENDANT qu'une version fraîche se prépare
//             (le visiteur n'attend jamais le recalcul)
//     tags  : étiquettes pour vider d'un coup : revalidateTag("produits")
// Chaque réponse reçoit un nouveau nonce CSP, même servie depuis le cache.

import { randomBytes } from "node:crypto";

interface Entry {
  html: string;
  nonce: string;
  csp: string;
  /** fin de fraîcheur (ms) */
  fresh: number;
  /** fin de la période « périmée mais servie » (ms) */
  expires: number;
  tags: string[];
  path: string;
}

export interface CacheRule {
  ttl: number;
  stale: number;
  tags: string[];
}

/** Lit `export const cache` d'une page : nombre ou { ttl, stale, tags }. null = pas de cache. */
export function cacheRule(value: unknown, params: Record<string, unknown> = {}): CacheRule | null {
  if (typeof value === "number") return value > 0 ? { ttl: value, stale: 0, tags: [] } : null;
  if (!value || typeof value !== "object") return null;
  const v = value as { ttl?: number; stale?: number; tags?: string[] | ((p: Record<string, unknown>) => string[]) };
  const ttl = Number(v.ttl);
  if (!(ttl > 0)) return null;
  const tags = typeof v.tags === "function" ? v.tags(params) : (v.tags ?? []);
  return { ttl, stale: Math.max(0, Number(v.stale) || 0), tags: tags.map(String) };
}

// Toutes les instances (une par appli) : revalidateTag() les vide toutes.
const REGISTRY = Symbol.for("lux.pageCaches");
const registry = (): Set<PageCache> => ((globalThis as any)[REGISTRY] ??= new Set<PageCache>());

export class PageCache {
  private entries = new Map<string, Entry>();
  /** Recalculs en cours (une seule fois par page, même si 1 000 visiteurs arrivent). */
  private refreshing = new Set<string>();

  constructor(private maxSize: number) {
    registry().add(this);
  }

  /** Page en cache avec un nonce tout neuf, ou null. `stale` : à recalculer en arrière-plan. */
  get(key: string): { html: string; csp: string; stale: boolean } | null {
    const e = this.entries.get(key);
    if (!e) return null;
    const now = Date.now();
    if (e.expires <= now) {
      this.entries.delete(key);
      return null;
    }
    // Accès récent : remonte en fin de liste (le moins utilisé sort en premier).
    this.entries.delete(key);
    this.entries.set(key, e);
    const fresh = newNonce();
    return {
      html: e.html.split(`nonce="${e.nonce}"`).join(`nonce="${fresh}"`),
      csp: e.csp.split(e.nonce).join(fresh),
      stale: e.fresh <= now,
    };
  }

  set(key: string, html: string, nonce: string, csp: string, rule: CacheRule) {
    if (this.entries.size >= this.maxSize && !this.entries.has(key)) this.entries.delete(this.entries.keys().next().value!);
    const now = Date.now();
    const path = key.split("?")[0];
    this.entries.set(key, { html, nonce, csp, fresh: now + rule.ttl * 1000, expires: now + (rule.ttl + rule.stale) * 1000, tags: rule.tags, path });
    this.refreshing.delete(key);
  }

  /** Vrai si l'appelant doit lancer le recalcul (personne d'autre ne l'a déjà lancé). */
  claimRefresh(key: string): boolean {
    if (this.refreshing.has(key)) return false;
    this.refreshing.add(key);
    return true;
  }
  releaseRefresh(key: string) {
    this.refreshing.delete(key);
  }

  /** Vide les pages portant cette étiquette. */
  invalidateTag(tag: string): number {
    let n = 0;
    for (const [k, e] of this.entries) if (e.tags.includes(tag)) (this.entries.delete(k), n++);
    return n;
  }
  /** Vide une adresse (et ses variantes ?a=b). "/blog/*" vide tout ce qui commence par /blog/. */
  invalidatePath(path: string): number {
    let n = 0;
    const prefix = path.endsWith("/*") ? path.slice(0, -1) : null;
    for (const [k, e] of this.entries) {
      if (prefix ? e.path.startsWith(prefix) : e.path === path) (this.entries.delete(k), n++);
    }
    return n;
  }

  clear() {
    this.entries.clear();
    this.refreshing.clear();
  }

  get size() {
    return this.entries.size;
  }
}

/** Vide les pages portant une étiquette, dans toutes les applis du processus. */
export function invalidateTag(tag: string): number {
  let n = 0;
  for (const c of registry()) n += c.invalidateTag(tag);
  return n;
}
export function invalidatePath(path: string): number {
  let n = 0;
  for (const c of registry()) n += c.invalidatePath(path);
  return n;
}
export function invalidateAll() {
  for (const c of registry()) c.clear();
}

/** Nonce CSP aléatoire (128 bits). */
export const newNonce = () => randomBytes(16).toString("base64");
