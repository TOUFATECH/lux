// Service d'optimisation des images : /_lux/image?src=/images/x.jpg&w=640&f=webp
//
// Sécurité :
//  - seulement des fichiers de public/ (pas d'URL externe → pas d'attaque SSRF)
//  - seulement les largeurs et formats prévus (impossible de saturer le serveur
//    en demandant des milliers de tailles différentes)
//  - taille d'image d'origine limitée, 2 conversions maximum en même temps
// Vitesse : chaque image convertie est gardée sur disque (.lux-cache/images)
// et mise en cache un an par le navigateur.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ResolvedConfig } from "../config/types.js";
import { setImageRuntime } from "../render/image.js";
import { send } from "./http.js";
import type { StaticDir } from "./static.js";

const FORMATS = { avif: "image/avif", webp: "image/webp", jpeg: "image/jpeg", png: "image/png" } as const;
type Format = keyof typeof FORMATS;
const SOURCE = /\.(jpe?g|png|webp|avif|tiff?|gif)$/i;
const ANIMATED = /\.gif$/i;
const MAX_PIXELS = 50_000_000; // image d'origine : 50 mégapixels maximum
const MAX_PARALLEL = 2;

type Sharp = (typeof import("sharp"))["default"];

export class ImageService {
  private sharp: Sharp | null | undefined;
  private pending = new Map<string, Promise<Buffer>>();
  private running = 0;
  private queue: (() => void)[] = [];
  private cacheDir: string;

  constructor(
    private cfg: ResolvedConfig,
    private publicFiles: StaticDir,
    root: string,
  ) {
    this.cacheDir = join(root, ".lux-cache", "images");
    // Le composant <Image> connaît ainsi les largeurs autorisées et la version des fichiers.
    setImageRuntime({
      widths: cfg.images.widths,
      formats: cfg.images.formats,
      version: (src) => {
        const file = this.publicFiles.resolve(src.slice(1));
        try {
          return file ? Math.floor(statSync(file).mtimeMs).toString(36) : null;
        } catch {
          return null;
        }
      },
    });
  }

  private async loadSharp(): Promise<Sharp | null> {
    if (this.sharp !== undefined) return this.sharp;
    try {
      this.sharp = (await import("sharp")).default;
    } catch {
      console.warn("  ⚠️  LUX <Image> : « sharp » n'est pas installé → images servies sans optimisation (npm install sharp).");
      this.sharp = null;
    }
    return this.sharp;
  }

  async handle(req: IncomingMessage, res: ServerResponse, url: URL) {
    const q = url.searchParams;
    const src = q.get("src") ?? "";
    const w = Number(q.get("w"));
    const f = q.get("f") as Format;

    // Paramètres stricts : tout le reste est refusé.
    if (!src.startsWith("/") || src.startsWith("//") || !SOURCE.test(src)) return send(res, 400, "Image invalide");
    if (!this.cfg.images.widths.includes(w)) return send(res, 400, "Largeur non autorisée");
    if (!(f in FORMATS)) return send(res, 400, "Format non autorisé");
    // GIF animé → WebP animé seulement (l'AVIF animé n'est pas pris en charge partout).
    if (ANIMATED.test(src) && f !== "webp") return send(res, 400, "Format non autorisé pour un GIF");
    const file = this.publicFiles.resolve(src.slice(1));
    if (!file || !existsSync(file)) return send(res, 404, "Image introuvable");

    const mtime = Math.floor(statSync(file).mtimeMs).toString(36);
    const quality = this.cfg.images.quality;
    const key = createHash("sha1").update(`${src}|${mtime}|${w}|${f}|${quality}`).digest("hex");
    // Version à jour dans l'URL → cache navigateur d'un an ; sinon 1 heure.
    const cache = q.get("v") === mtime ? "public, max-age=31536000, immutable" : "public, max-age=3600";
    const etag = `"${key.slice(0, 20)}"`;
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304, { ETag: etag, "Cache-Control": cache });
      return void res.end();
    }

    const sharp = await this.loadSharp();
    let body: Buffer;
    let type: string = FORMATS[f];
    if (!sharp) {
      body = readFileSync(file); // repli : image d'origine
      const ext = SOURCE.exec(file)![1].toLowerCase();
      type = ext === "gif" ? "image/gif" : ext.startsWith("png") ? "image/png" : "image/jpeg";
    } else {
      body = await this.convert(sharp, file, key, w, f, quality);
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": body.length, "Cache-Control": cache, ETag: etag, Vary: "Accept" });
    res.end(req.method === "HEAD" ? undefined : body);
  }

  /** Conversion avec cache disque, requêtes identiques regroupées et parallélisme limité. */
  private convert(sharp: Sharp, file: string, key: string, w: number, f: Format, quality: number): Promise<Buffer> {
    const cached = join(this.cacheDir, `${key}.${f}`);
    if (existsSync(cached)) return Promise.resolve(readFileSync(cached));
    const inFlight = this.pending.get(key);
    if (inFlight) return inFlight;

    const job = this.slot(async () => {
      // Fichier lu en mémoire puis refermé : passé par son chemin, la bibliothèque
      // d'images le garde ouvert et Windows refuse ensuite de le remplacer ou supprimer.
      const input = await readFile(file);
      // GIF : toutes les images de l'animation (limite de pixels appliquée à l'ensemble).
      let img = sharp(input, { limitInputPixels: MAX_PIXELS, failOn: "error", animated: ANIMATED.test(file) })
        .rotate() // respecte l'orientation des photos de téléphone
        .resize({ width: w, withoutEnlargement: true });
      if (f === "avif") img = img.avif({ quality: Math.max(30, quality - 20), effort: 2 });
      else if (f === "webp") img = img.webp({ quality });
      else if (f === "png") img = img.png({ compressionLevel: 9, palette: true });
      else img = img.jpeg({ quality, mozjpeg: true });
      const out = await img.toBuffer();
      mkdirSync(this.cacheDir, { recursive: true });
      const tmp = `${cached}.${process.pid}.tmp`;
      writeFileSync(tmp, out);
      renameSync(tmp, cached); // écriture atomique
      return out;
    }).finally(() => this.pending.delete(key));
    this.pending.set(key, job);
    return job;
  }

  // File d'attente : au plus MAX_PARALLEL conversions en même temps (protège le processeur).
  private async slot<T>(fn: () => Promise<T>): Promise<T> {
    if (this.running >= MAX_PARALLEL) await new Promise<void>((r) => this.queue.push(r));
    this.running++;
    try {
      return await fn();
    } finally {
      this.running--;
      this.queue.shift()?.();
    }
  }
}
