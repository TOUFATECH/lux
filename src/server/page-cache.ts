// Cache des pages HTML en mémoire (export const cache = secondes dans une page).
// Chaque réponse reçoit un nouveau nonce CSP, même servie depuis le cache.

import { randomBytes } from "node:crypto";

interface Entry {
  html: string;
  nonce: string;
  csp: string;
  expires: number;
}

export class PageCache {
  private entries = new Map<string, Entry>();

  constructor(private maxSize: number) {}

  /** Page en cache avec un nonce tout neuf, ou null. */
  get(key: string): { html: string; csp: string } | null {
    const e = this.entries.get(key);
    if (!e) return null;
    if (e.expires <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    const fresh = newNonce();
    return {
      html: e.html.split(`nonce="${e.nonce}"`).join(`nonce="${fresh}"`),
      csp: e.csp.split(e.nonce).join(fresh),
    };
  }

  set(key: string, html: string, nonce: string, csp: string, ttlSeconds: number) {
    // Le plus ancien sort quand le cache est plein.
    if (this.entries.size >= this.maxSize) this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, { html, nonce, csp, expires: Date.now() + ttlSeconds * 1000 });
  }

  clear() {
    this.entries.clear();
  }
}

/** Nonce CSP aléatoire (128 bits). */
export const newNonce = () => randomBytes(16).toString("base64");
