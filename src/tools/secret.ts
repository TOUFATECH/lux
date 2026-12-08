// Clés dérivées de LUX_SECRET : une clé différente par usage (cookies signés, chiffrés,
// sessions), pour qu'une fuite dans un usage ne compromette pas les autres.

import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { fallbackSecret } from "../config/config.js";

let warned = false;

/** Secret principal (LUX_SECRET). Sans lui : secret aléatoire, perdu au redémarrage. */
export function mainSecret(): string {
  const s = process.env.LUX_SECRET;
  if (s && s.length >= 32) return s;
  if (s) throw new Error("LUX : LUX_SECRET doit faire au moins 32 caractères.");
  if (!warned && process.env.NODE_ENV === "production") {
    warned = true;
    console.warn("[LUX] LUX_SECRET absent : cookies signés et sessions seront invalides au prochain redémarrage.");
  }
  return fallbackSecret();
}

const keys = new Map<string, Buffer>();

/** Clé de 32 octets réservée à un usage (HKDF-SHA256). */
export function keyFor(purpose: string): Buffer {
  const id = `${purpose}|${mainSecret()}`;
  let k = keys.get(id);
  if (!k) {
    k = Buffer.from(hkdfSync("sha256", mainSecret(), "lux", `lux:${purpose}`, 32));
    keys.set(id, k);
  }
  return k;
}

/** Signature HMAC-SHA256 en base64url. */
export const sign = (purpose: string, data: string) => createHmac("sha256", keyFor(purpose)).update(data).digest("base64url");

/** Comparaison en temps constant (pas de fuite par le temps de réponse). */
export function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
