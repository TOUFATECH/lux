// Fichiers statiques : public/ et fichiers compilés (/_lux/).
// Sécurité : pas de sortie du dossier (../), pas de fichiers cachés, liens symboliques vérifiés.
// Vitesse : ETag/304, version pré-compressée (.br/.gz) ou compression à la volée.
// Médias : lecture par morceaux (Range → 206), indispensable pour avancer dans une vidéo
// et pour que Safari (iPhone, Mac) accepte de lire une vidéo ou un son.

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
  ".apng": "image/apng",
  ".jxl": "image/jxl",
  ".bmp": "image/bmp",
  ".pdf": "application/pdf",
  // Vidéo
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".webm": "video/webm",
  ".ogv": "video/ogg",
  ".mov": "video/quicktime",
  ".m3u8": "application/vnd.apple.mpegurl",
  ".ts": "video/mp2t",
  ".vtt": "text/vtt; charset=utf-8",
  // Son
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
  // Documents
  ".csv": "text/csv; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".odt": "application/vnd.oasis.opendocument.text",
  ".ods": "application/vnd.oasis.opendocument.spreadsheet",
  ".zip": "application/zip",
  ".epub": "application/epub+zip",
  // Polices, 3D, WebAssembly
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".wasm": "application/wasm",
};
const COMPRESSIBLE = /^(text\/|application\/(json|xml|manifest|wasm|vnd\.apple\.mpegurl)|image\/svg|model\/gltf\+json|font\/(ttf|otf))/;
// Un SVG ouvert directement peut contenir du script : il est servi dans un bac à sable.
const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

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
  const headers: Record<string, string | number> = { "Content-Type": type, "Cache-Control": cache, ETag: etag, "Accept-Ranges": "bytes" };
  if (type === "image/svg+xml") headers["Content-Security-Policy"] = SVG_CSP;
  const head = req.method === "HEAD";

  // Lecture par morceaux (vidéo, son, gros PDF) : « Range: bytes=début-fin ».
  const range = req.headers.range;
  if (range && !head && (!req.headers["if-range"] || req.headers["if-range"] === etag)) {
    const r = parseRange(range, st.size);
    if (r === "invalide") {
      res.writeHead(416, { "Content-Range": `bytes */${st.size}`, "Accept-Ranges": "bytes" });
      res.end();
      return true;
    }
    if (r) {
      res.writeHead(206, { ...headers, "Content-Range": `bytes ${r.start}-${r.end}/${st.size}`, "Content-Length": r.end - r.start + 1 });
      createReadStream(file, { start: r.start, end: r.end }).pipe(res);
      return true;
    }
  }

  const enc = COMPRESSIBLE.test(type) && st.size > 1024 ? pickEncoding(req) : null;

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

/** « bytes=0-1023 », « bytes=500- », « bytes=-500 ». Une seule plage (les navigateurs n'en demandent qu'une). */
export function parseRange(header: string, size: number): { start: number; end: number } | "invalide" | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return null; // plages multiples ou format inconnu : fichier entier
  let start: number;
  let end: number;
  if (m[1] === "") {
    // Les N derniers octets
    const n = Number(m[2]);
    if (n === 0) return "invalide";
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) return "invalide";
  return { start, end };
}
