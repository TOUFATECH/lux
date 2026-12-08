// Passerelle Node ⇄ cœur de LUX : transforme une requête Node en requête du cœur,
// et écrit la réponse du cœur dans la réponse Node. Utilisée par le serveur Node
// et par la fonction Vercel (sans le reste du serveur : ni disque, ni images).

import type { IncomingMessage, ServerResponse } from "node:http";
import { brotliCompressSync, constants as zlib, gzipSync } from "node:zlib";
import type { ResolvedConfig } from "../config/types.js";
import { clientIp, isHttps } from "../security/origin.js";
import { isLite, type Incoming, type Out } from "./app.js";
import { buildRequest, pickEncoding, toWebRequest } from "./http.js";

const COMPRESSIBLE = /^(text\/|application\/(json|xml|javascript|manifest)|image\/svg)/;

/** Requête entrante (vue du cœur) construite à partir de la requête Node, sans copie inutile. */
export function nodeIncoming(req: IncomingMessage, cfg: ResolvedConfig): Incoming {
  const trust = cfg.server.trustProxy;
  const https = isHttps(req, trust);
  const path = req.url ?? "/";
  let url: URL;
  try {
    url = new URL(path, `${https ? "https" : "http"}://${req.headers.host ?? "localhost"}`);
  } catch {
    // Hôte invalide : le contrôle Host du cœur refusera la requête.
    url = new URL(path.startsWith("/") ? path : "/", "http://localhost");
  }
  let full: Promise<Request | null> | undefined;
  return {
    method: (req.method ?? "GET").toUpperCase(),
    url,
    header(name) {
      const v = req.headers[name.toLowerCase()];
      return v == null ? null : Array.isArray(v) ? v.join(", ") : String(v);
    },
    ip: clientIp(req, trust),
    https,
    request: () => (full ??= toWebRequest(req, url, cfg.server.maxBodySize, https)),
    requestNoBody: () => buildRequest(req, url, https),
  };
}

/** Écrit une réponse du cœur dans la réponse Node (compression des textes, streaming SSE). */
export async function writeResponse(req: IncomingMessage, res: ServerResponse, out: Out) {
  if (isLite(out)) return writeLite(req, res, out.status, out.headers, out.body, out.cookies);
  const response = out;
  res.statusCode = response.status;
  const cookies = response.headers.getSetCookie();
  response.headers.forEach((v, k) => {
    if (k !== "set-cookie") res.setHeader(k, v);
  });
  if (cookies.length) res.setHeader("Set-Cookie", cookies);
  const type = response.headers.get("content-type") ?? "";

  if (!response.body || req.method === "HEAD" || response.status === 204 || response.status === 304) {
    await response.body?.cancel();
    return void res.end();
  }
  // Flux continu (Server-Sent Events, réponses d'IA…) : envoyé au fil de l'eau.
  if (type.startsWith("text/event-stream") || response.headers.get("x-lux-stream") === "1") {
    res.flushHeaders();
    const reader = response.body.getReader();
    req.on("close", () => void reader.cancel().catch(() => {}));
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
    return void res.end();
  }

  finish(req, res, Buffer.from(await response.arrayBuffer()), type, response.headers.has("content-encoding"));
}

/** Réponse légère : écrite directement, sans passer par un objet Response. */
function writeLite(req: IncomingMessage, res: ServerResponse, status: number, headers: Record<string, string>, body: string | null, cookies?: string[]) {
  res.statusCode = status;
  for (const k in headers) res.setHeader(k, headers[k]);
  if (cookies?.length) res.setHeader("Set-Cookie", cookies);
  if (body === null || req.method === "HEAD") return void res.end();
  finish(req, res, Buffer.from(body), headers["Content-Type"] ?? "", false);
}

/** Compresse (Brotli/gzip) si utile, puis envoie. */
function finish(req: IncomingMessage, res: ServerResponse, buf: Buffer, type: string, encoded: boolean) {
  const enc = COMPRESSIBLE.test(type) && !encoded && buf.length > 1024 ? pickEncoding(req) : null;
  if (enc === "br") buf = brotliCompressSync(buf, { params: { [zlib.BROTLI_PARAM_QUALITY]: 4 } });
  else if (enc === "gzip") buf = gzipSync(buf, { level: 6 });
  if (enc) {
    res.setHeader("Content-Encoding", enc);
    res.setHeader("Vary", "Accept-Encoding");
  }
  res.setHeader("Content-Length", buf.length);
  res.end(buf);
}

