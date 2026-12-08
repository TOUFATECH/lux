// Fichiers : recevoir un envoi (photo, PDF, vidéo…) en sécurité, et proposer un
// téléchargement propre.
//
//   import { readUpload, download } from "@toufatech/lux/files";
//
//   export async function action({ formData }) {
//     const f = await readUpload(formData.get("cv"), { accept: ["pdf", "document"], maxSize: "5 Mo" });
//     if (!f.ok) return { erreur: f.error };
//     await stocker(f.name, f.bytes);        // nom aléatoire, type vérifié
//   }
//
//   export async function GET() {
//     return download(await lireFacture(), { name: "Facture n°42.pdf" });
//   }
//
// Sécurité : le VRAI type est lu dans le contenu (« magic bytes »), pas dans le nom
// ni dans ce que dit le navigateur : un « photo.jpg » qui est en réalité un script est refusé.
// Le nom donné par le visiteur n'est jamais utilisé pour écrire sur le disque.

import { randomBytes } from "node:crypto";

export type FileKind = "image" | "video" | "audio" | "pdf" | "document" | "archive" | "text";

interface Signature {
  ext: string;
  mime: string;
  kind: FileKind;
  test: (b: Uint8Array) => boolean;
}

const at = (b: Uint8Array, offset: number, ...bytes: number[]) => bytes.every((x, i) => b[offset + i] === x);
const ascii = (b: Uint8Array, offset: number, s: string) => at(b, offset, ...[...s].map((c) => c.charCodeAt(0)));
const ftyp = (b: Uint8Array, ...brands: string[]) => ascii(b, 4, "ftyp") && brands.some((x) => ascii(b, 8, x));

// Ordre important : du plus précis au plus général.
const SIGNATURES: Signature[] = [
  { ext: "jpg", mime: "image/jpeg", kind: "image", test: (b) => at(b, 0, 0xff, 0xd8, 0xff) },
  { ext: "png", mime: "image/png", kind: "image", test: (b) => at(b, 0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) },
  { ext: "gif", mime: "image/gif", kind: "image", test: (b) => ascii(b, 0, "GIF87a") || ascii(b, 0, "GIF89a") },
  { ext: "webp", mime: "image/webp", kind: "image", test: (b) => ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP") },
  { ext: "avif", mime: "image/avif", kind: "image", test: (b) => ftyp(b, "avif", "avis") },
  { ext: "heic", mime: "image/heic", kind: "image", test: (b) => ftyp(b, "heic", "heix", "mif1", "msf1") },
  { ext: "mp4", mime: "video/mp4", kind: "video", test: (b) => ftyp(b, "isom", "iso2", "mp41", "mp42", "avc1", "dash", "M4V ") },
  { ext: "mov", mime: "video/quicktime", kind: "video", test: (b) => ftyp(b, "qt  ") },
  { ext: "m4a", mime: "audio/mp4", kind: "audio", test: (b) => ftyp(b, "M4A ", "M4B ") },
  { ext: "webm", mime: "video/webm", kind: "video", test: (b) => at(b, 0, 0x1a, 0x45, 0xdf, 0xa3) },
  { ext: "mp3", mime: "audio/mpeg", kind: "audio", test: (b) => ascii(b, 0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
  { ext: "wav", mime: "audio/wav", kind: "audio", test: (b) => ascii(b, 0, "RIFF") && ascii(b, 8, "WAVE") },
  { ext: "ogg", mime: "audio/ogg", kind: "audio", test: (b) => ascii(b, 0, "OggS") },
  { ext: "flac", mime: "audio/flac", kind: "audio", test: (b) => ascii(b, 0, "fLaC") },
  { ext: "pdf", mime: "application/pdf", kind: "pdf", test: (b) => ascii(b, 0, "%PDF-") },
  { ext: "zip", mime: "application/zip", kind: "archive", test: (b) => at(b, 0, 0x50, 0x4b, 0x03, 0x04) },
];

// Formats Office (docx, xlsx, pptx, odt…) : ce sont des ZIP ; l'extension précise le type.
const OFFICE: Record<string, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
};
const TEXT_EXT: Record<string, string> = { txt: "text/plain", csv: "text/csv", md: "text/markdown" };

export interface Detected {
  ext: string;
  mime: string;
  kind: FileKind;
}

/** Type réel d'un fichier d'après son contenu (et son extension pour Office / texte). */
export function detectType(bytes: Uint8Array, name = ""): Detected | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  for (const s of SIGNATURES) {
    if (!s.test(bytes)) continue;
    if (s.ext === "zip" && OFFICE[ext]) return { ext, mime: OFFICE[ext], kind: "document" };
    return { ext: s.ext, mime: s.mime, kind: s.kind };
  }
  // Texte simple : seulement si le contenu est du texte lisible, sans balise HTML ni SVG (risque XSS).
  if (TEXT_EXT[ext] && looksLikePlainText(bytes)) return { ext, mime: TEXT_EXT[ext], kind: "text" };
  return null;
}

function looksLikePlainText(b: Uint8Array): boolean {
  const sample = b.subarray(0, 4096);
  for (const x of sample) if (x < 32 && x !== 9 && x !== 10 && x !== 13) return false; // caractère de contrôle : binaire
  const head = new TextDecoder().decode(sample).toLowerCase();
  return !/<\s*(script|svg|html|iframe|object|embed)/.test(head);
}

/** "5 Mo", "500 Ko", "2 Go" ou un nombre d'octets. */
export function parseSize(v: string | number): number {
  if (typeof v === "number") return v;
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(o|ko|mo|go|b|kb|mb|gb)?\s*$/i.exec(v);
  if (!m) throw new Error(`LUX files : taille invalide « ${v} »`);
  const n = Number(m[1].replace(",", "."));
  const unit = (m[2] ?? "o").toLowerCase();
  const mult = { o: 1, b: 1, ko: 1024, kb: 1024, mo: 1024 ** 2, mb: 1024 ** 2, go: 1024 ** 3, gb: 1024 ** 3 }[unit]!;
  return Math.floor(n * mult);
}

export interface UploadOptions {
  /** Familles ou extensions acceptées, ex. ["image"], ["pdf", "docx"]. Défaut : images seulement. */
  accept?: (FileKind | string)[];
  /** Taille maximale. Défaut : "10 Mo" */
  maxSize?: string | number;
}

export type Upload =
  | { ok: true; bytes: Uint8Array; size: number; ext: string; mime: string; kind: FileKind; name: string; originalName: string }
  | { ok: false; error: string };

/** Vérifie un fichier envoyé par un formulaire. `name` est aléatoire et sûr pour l'enregistrer. */
export async function readUpload(value: unknown, opts: UploadOptions = {}): Promise<Upload> {
  const accept = opts.accept ?? ["image"];
  const max = parseSize(opts.maxSize ?? "10 Mo");
  if (!value || typeof value !== "object" || typeof (value as Blob).arrayBuffer !== "function") return { ok: false, error: "Aucun fichier reçu." };
  const file = value as File;
  if (file.size === 0) return { ok: false, error: "Le fichier est vide." };
  if (file.size > max) return { ok: false, error: `Fichier trop lourd (maximum ${formatSize(max)}).` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectType(bytes, file.name ?? "");
  if (!type) return { ok: false, error: "Type de fichier non reconnu ou non autorisé." };
  if (!accept.includes(type.kind) && !accept.includes(type.ext)) {
    return { ok: false, error: `Type de fichier refusé (${type.ext}). Acceptés : ${accept.join(", ")}.` };
  }
  return {
    ok: true,
    bytes,
    size: bytes.length,
    ...type,
    name: `${randomBytes(12).toString("base64url")}.${type.ext}`,
    originalName: safeFileName(file.name ?? `fichier.${type.ext}`),
  };
}

/** Nom de fichier lisible et sans danger (pas de chemin, pas de caractère de contrôle). */
export function safeFileName(name: string): string {
  const base = String(name).split(/[\\/]/).pop() ?? "";
  const clean = base
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 150);
  return clean || "fichier";
}

export function formatSize(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1).replace(".0", "")} Go`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1).replace(".0", "")} Mo`;
  if (n >= 1024) return `${Math.round(n / 1024)} Ko`;
  return `${n} o`;
}

export interface DownloadOptions {
  /** Nom proposé au visiteur (accents acceptés) */
  name: string;
  /** Type MIME. Défaut : deviné depuis le contenu, sinon application/octet-stream */
  type?: string;
  /** Ouvrir dans le navigateur (PDF, image) au lieu de télécharger */
  inline?: boolean;
  /** Cache-Control. Défaut : "private, no-store" (documents personnels) */
  cache?: string;
}

/** Réponse de téléchargement sûre (nom correct même avec accents, pas d'exécution de script). */
export function download(body: Uint8Array | ArrayBuffer | Blob | ReadableStream | string, opts: DownloadOptions): Response {
  const name = safeFileName(opts.name);
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  let type = opts.type;
  if (!type && body instanceof Uint8Array) type = detectType(body, name)?.mime;
  const headers = new Headers({
    "Content-Type": type ?? "application/octet-stream",
    // RFC 6266 : nom ASCII de secours + nom exact encodé (accents, espaces).
    "Content-Disposition": `${opts.inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    "X-Content-Type-Options": "nosniff",
    // Un fichier ouvert dans le navigateur ne peut exécuter aucun script.
    "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    "Cache-Control": opts.cache ?? "private, no-store",
  });
  if (body instanceof Uint8Array || body instanceof ArrayBuffer) headers.set("Content-Length", String(body.byteLength));
  return new Response(body as BodyInit, { status: 200, headers });
}
