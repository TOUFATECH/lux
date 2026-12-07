// D'où vient la requête ? IP du visiteur, HTTPS, même site ou autre site (anti-CSRF).

import type { IncomingMessage } from "node:http";

/** Adresse IP du visiteur. Avec trustProxy (Cloudflare, Nginx), lue dans les en-têtes du proxy. */
export function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const cf = req.headers["cf-connecting-ip"];
    if (typeof cf === "string") return cf;
    const xff = req.headers["x-forwarded-for"];
    if (typeof xff === "string") return xff.split(",")[0].trim();
  }
  return req.socket.remoteAddress ?? "inconnue";
}

/** Vrai si la connexion est en HTTPS (directement ou via un proxy de confiance). */
export function isHttps(req: IncomingMessage, trustProxy: boolean): boolean {
  if ((req.socket as { encrypted?: boolean }).encrypted) return true;
  return trustProxy && req.headers["x-forwarded-proto"] === "https";
}

/** Vrai si un formulaire envoyé vient bien de ce site (Origin ou Referer = Host). */
export function sameOrigin(req: IncomingMessage, trustProxy: boolean): boolean {
  const host = (trustProxy && req.headers["x-forwarded-host"]) || req.headers.host;
  const source = req.headers.origin ?? req.headers.referer;
  if (!host || typeof source !== "string") return false;
  try {
    return new URL(source).host === host;
  } catch {
    return false;
  }
}

/** Vrai si un navigateur appelle depuis un autre site. Les appels serveur-à-serveur passent. */
export function isCrossSite(req: IncomingMessage, trustProxy: boolean): boolean {
  if (req.headers["sec-fetch-site"] === "cross-site") return true;
  if (req.headers.origin) return !sameOrigin(req, trustProxy);
  return false;
}

/** Lecture d'un en-tête, quelle que soit la plateforme. */
export type HeaderReader = (name: string) => string | null;

/** Version « en-têtes » de sameOrigin (Request standard, toutes plateformes). */
export function sameOriginHeaders(header: HeaderReader, trustProxy: boolean): boolean {
  const host = (trustProxy && header("x-forwarded-host")) || header("host");
  const source = header("origin") ?? header("referer");
  if (!host || !source) return false;
  try {
    return new URL(source).host === host;
  } catch {
    return false;
  }
}

/** Version « en-têtes » de isCrossSite. */
export function isCrossSiteHeaders(header: HeaderReader, trustProxy: boolean): boolean {
  if (header("sec-fetch-site") === "cross-site") return true;
  if (header("origin")) return !sameOriginHeaders(header, trustProxy);
  return false;
}
