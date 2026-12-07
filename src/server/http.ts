// Outils HTTP : lire une requête, la convertir en Request standard, envoyer une réponse
// (avec ETag et compression Brotli/gzip).

import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { brotliCompressSync, constants as zlib, gzipSync } from "node:zlib";

/** Méthodes HTTP acceptées (les autres reçoivent 405). */
export const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];

export const isWrite = (method: string) => method !== "GET" && method !== "HEAD" && method !== "OPTIONS";

/** Lit le corps de la requête. null = trop volumineux. */
export function readBody(req: IncomingMessage, maxSize: number): Promise<Buffer | null> {
  return new Promise((ok, fail) => {
    // Refus immédiat si la taille annoncée dépasse la limite.
    if (Number(req.headers["content-length"]) > maxSize) return ok(null);
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > maxSize) {
        req.destroy();
        ok(null);
      } else chunks.push(c);
    });
    req.on("end", () => ok(Buffer.concat(chunks)));
    req.on("error", fail);
  });
}

/** Request standard sans corps (pages GET). request.url porte le vrai protocole. */
export function buildRequest(req: IncomingMessage, url: URL, https: boolean, body?: ArrayBuffer): Request {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
    else if (v != null) headers.set(k, v);
  }
  const origin = `${https ? "https" : "http"}://${req.headers.host ?? "localhost"}`;
  return new Request(new URL(url.pathname + url.search, origin), { method: (req.method ?? "GET").toUpperCase(), headers, body });
}

/** Construit une Request standard du Web à partir de la requête Node. null = corps trop gros.
 *  request.url porte le vrai protocole (https derrière un proxy de confiance). */
export async function toWebRequest(req: IncomingMessage, url: URL, maxBody: number, https = false): Promise<Request | null> {
  const method = (req.method ?? "GET").toUpperCase();
  let body: ArrayBuffer | undefined;
  if (method !== "GET" && method !== "HEAD") {
    const raw = await readBody(req, maxBody);
    if (raw === null) return null;
    body = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
  }
  return buildRequest(req, url, https, body);
}

/** Envoie une Response standard (routes API, actions). */
export async function sendWebResponse(res: ServerResponse, response: Response, headOnly = false) {
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  res.end(headOnly ? null : Buffer.from(await response.arrayBuffer()));
}

/** Réponse simple (texte ou HTML court). */
export function send(res: ServerResponse, status: number, body: string, type = "text/plain; charset=utf-8") {
  if (res.headersSent) return void res.end();
  res.writeHead(status, { "Content-Type": type });
  res.end(body);
}

export const sendJson = (res: ServerResponse, status: number, data: unknown) =>
  send(res, status, JSON.stringify(data), "application/json; charset=utf-8");

/** Choisit la meilleure compression acceptée par le navigateur. */
export function pickEncoding(req: IncomingMessage): "br" | "gzip" | null {
  const ae = String(req.headers["accept-encoding"] ?? "");
  if (/\bbr\b/.test(ae)) return "br";
  if (/\bgzip\b/.test(ae)) return "gzip";
  return null;
}

/** Envoie un contenu texte avec ETag (304 si inchangé) et compression au-delà d'1 Ko. */
export function sendBody(req: IncomingMessage, res: ServerResponse, status: number, body: string, type: string, cache = "no-cache") {
  const etag = `W/"${createHash("sha1").update(body).digest("base64url").slice(0, 16)}"`;
  res.setHeader("Vary", "Accept-Encoding");
  res.setHeader("Cache-Control", cache);
  if (status === 200) {
    res.setHeader("ETag", etag);
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304);
      return void res.end();
    }
  }
  let buf: Buffer = Buffer.from(body);
  const enc = buf.length > 1024 ? pickEncoding(req) : null;
  if (enc === "br") buf = brotliCompressSync(buf, { params: { [zlib.BROTLI_PARAM_QUALITY]: 4 } });
  else if (enc === "gzip") buf = gzipSync(buf, { level: 6 });
  if (enc) res.setHeader("Content-Encoding", enc);
  res.writeHead(status, { "Content-Type": type, "Content-Length": buf.length });
  res.end(req.method === "HEAD" ? undefined : buf);
}
