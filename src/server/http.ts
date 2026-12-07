// Outils HTTP pour Node : lire une requête, la convertir en Request standard, réponses simples.

import type { IncomingMessage, ServerResponse } from "node:http";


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


/** Réponse simple (texte ou HTML court). */
export function send(res: ServerResponse, status: number, body: string, type = "text/plain; charset=utf-8") {
  if (res.headersSent) return void res.end();
  res.writeHead(status, { "Content-Type": type });
  res.end(body);
}


/** Choisit la meilleure compression acceptée par le navigateur. */
export function pickEncoding(req: IncomingMessage): "br" | "gzip" | null {
  const ae = String(req.headers["accept-encoding"] ?? "");
  if (/\bbr\b/.test(ae)) return "br";
  if (/\bgzip\b/.test(ae)) return "gzip";
  return null;
}

