// Fichiers statiques : public/ et fichiers compilés (/_lux/).
// Sécurité : pas de sortie du dossier (../), pas de fichiers cachés, liens symboliques vérifiés.
// Vitesse : ETag/304, version pré-compressée (.br/.gz) ou compression à la volée.

import { createReadStream, existsSync, realpathSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";
import { constants as zlib, createBrotliCompress, createGzip } from "node:zlib";
import { pickEncoding } from "./http.js";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};
const COMPRESSIBLE = /^(text\/|application\/(json|xml|manifest)|image\/svg)/;

/** Dossier servi en toute sécurité. */
export class StaticDir {
  private real: string;

  constructor(
    private base: string,
    private cache: string,
  ) {
    this.real = existsSync(base) ? realpathSync(base) : base;
  }

  /** Sert le fichier correspondant au chemin d'URL. false = pas de fichier, on continue. */
  serve(req: IncomingMessage, res: ServerResponse, urlPath: string): boolean {
    const file = this.resolve(urlPath);
    return file !== null && serveFile(req, res, file, this.cache);
  }

  /** Chemin réel du fichier, ou null s'il sort du dossier ou est caché. */
  resolve(urlPath: string): string | null {
    let decoded: string;
    try {
      decoded = decodeURIComponent(urlPath);
    } catch {
      return null;
    }
    if (decoded.includes("\0")) return null;
    // Les fichiers et dossiers cachés (.env, .git…) ne sont jamais servis.
    if (decoded.split(/[\\/]/).some((p) => p.startsWith("."))) return null;
    const full = resolve(this.base, decoded);
    if (!(full === this.base || full.startsWith(this.base + sep))) return null;
    // Lien symbolique : sa vraie destination doit rester dans le dossier.
    try {
      const real = realpathSync(full);
      return real === this.real || real.startsWith(this.real + sep) ? full : null;
    } catch {
      return null;
    }
  }
}

function serveFile(req: IncomingMessage, res: ServerResponse, file: string, cache: string): boolean {
  let st;
  try {
    st = statSync(file);
  } catch {
    return false;
  }
  if (!st.isFile()) return false;
  const type = MIME[extname(file).toLowerCase()] ?? "application/octet-stream";
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  res.setHeader("Vary", "Accept-Encoding");
  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304, { ETag: etag, "Cache-Control": cache });
    res.end();
    return true;
  }
  const headers: Record<string, string | number> = { "Content-Type": type, "Cache-Control": cache, ETag: etag };
  const enc = COMPRESSIBLE.test(type) && st.size > 1024 ? pickEncoding(req) : null;
  const head = req.method === "HEAD";

  // Version pré-compressée par le build (.br / .gz) si elle existe…
  const pre = enc ? file + (enc === "br" ? ".br" : ".gz") : null;
  if (enc && pre && existsSync(pre)) {
    res.writeHead(200, { ...headers, "Content-Encoding": enc, "Content-Length": statSync(pre).size });
    if (head) res.end();
    else createReadStream(pre).pipe(res);
    return true;
  }
  // …sinon compression à la volée pour les fichiers texte.
  if (enc) {
    res.writeHead(200, { ...headers, "Content-Encoding": enc });
    if (head) res.end();
    else {
      const z = enc === "br" ? createBrotliCompress({ params: { [zlib.BROTLI_PARAM_QUALITY]: 5 } }) : createGzip();
      createReadStream(file).pipe(z).pipe(res);
    }
    return true;
  }
  res.writeHead(200, { ...headers, "Content-Length": st.size });
  if (head) res.end();
  else createReadStream(file).pipe(res);
  return true;
}
