// Adaptateur Node.js : branche le cœur de LUX (app.ts) sur un serveur HTTP Node.
// Il gère ce qui est propre à Node : fichiers sur disque, optimisation d'images,
// compression, rechargement automatique en développement. Tout le reste passe par
// le cœur, commun à Node, Vercel et Cloudflare.
//
// Ordre de traitement d'une requête :
//   1. contrôles du cœur (guard) → URL, méthode, Host, LUX Shield
//   2. /_lux/reload (dev), /_lux/image, /_lux/… (fichiers compilés), public/…
//   3. cœur (app.handle) → SEO, routes API, pages, actions, 404

import { existsSync, readFileSync } from "node:fs";
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants as zlib, gzipSync } from "node:zlib";
import { OUT, type Manifest } from "../build/manifest.js";
import { resolveConfig } from "../config/config.js";
import type { ResolvedConfig } from "../config/types.js";
import { productionWarnings, SECURITY_HEADERS } from "../security/headers.js";
import { clientIp, isHttps } from "../security/origin.js";
import { createApp, isLite, type Incoming, type LuxApp, type Module, type Out } from "./app.js";
import { buildRequest, pickEncoding, send, toWebRequest } from "./http.js";
import { ImageService } from "./images.js";
import { StaticDir } from "./static.js";

export interface LuxServerOptions {
  root: string;
  dev?: boolean;
  /** Réglages (sinon : valeurs par défaut + variables d'environnement) */
  config?: ResolvedConfig;
}

export interface LuxServer {
  server: Server;
  config: ResolvedConfig;
  app: LuxApp;
  /** À appeler après une recompilation (mode dev) : recharge le manifeste et prévient le navigateur. */
  reload(): void;
  /** Gestionnaire Node brut (req, res) : pour l'intégrer à un autre serveur, Vercel, ou les tests. */
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>;
}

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
  if (isLite(out)) return writeLite(req, res, out.status, out.headers, out.body);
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
function writeLite(req: IncomingMessage, res: ServerResponse, status: number, headers: Record<string, string>, body: string | null) {
  res.statusCode = status;
  for (const k in headers) res.setHeader(k, headers[k]);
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

export function createLuxServer({ root, dev = false, config }: LuxServerOptions): LuxServer {
  root = resolve(root);
  const cfg = config ?? resolveConfig();
  const outDir = join(root, OUT.live);
  const manifestPath = join(outDir, "manifest.json");
  const readManifest = (): Manifest => {
    if (!existsSync(manifestPath)) throw new Error("LUX : aucun build trouvé. Lance d'abord « lux build ».");
    return JSON.parse(readFileSync(manifestPath, "utf8"));
  };
  let manifest = readManifest();

  /** Charge un module compilé. En dev, l'identifiant de build évite le cache de Node ;
   *  en production, chaque module est gardé en mémoire après le premier chargement. */
  const modules = new Map<string, Promise<Module>>();
  const load = (name: string): Promise<Module> => {
    const url = pathToFileURL(join(outDir, "server", name + ".js")).href;
    if (dev) return import(`${url}?v=${manifest.buildId}`);
    let m = modules.get(name);
    if (!m) modules.set(name, (m = import(url)));
    return m;
  };

  const app = createApp({ getManifest: () => manifest, cfg, dev, load });
  // Fichiers compilés : empreinte dans le nom → cache d'un an. public/ : 1 heure.
  const compiled = new StaticDir(join(outDir, "client"), dev ? "no-cache" : "public, max-age=31536000, immutable");
  const publicFiles = new StaticDir(join(root, "public"), dev ? "no-cache" : "public, max-age=3600");
  const images = new ImageService(cfg, publicFiles, root);
  const reloadClients = new Set<ServerResponse>();

  if (!dev) for (const w of productionWarnings(cfg)) console.warn(`  ⚠️  ${w}`);

  async function handle(req: IncomingMessage, res: ServerResponse) {
    // En-têtes de sécurité aussi sur les fichiers statiques.
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    try {
      const inc = nodeIncoming(req, cfg);
      const blocked = app.guard(inc);
      if (blocked) return await writeResponse(req, res, blocked);
      const { pathname } = inc.url;
      const readOnly = inc.method === "GET" || inc.method === "HEAD";

      if (dev && pathname === "/_lux/reload") return liveReload(req, res);
      if (pathname === "/_lux/image" && readOnly) return await images.handle(req, res, inc.url);
      if (pathname.startsWith("/_lux/") && compiled.serve(req, res, pathname.slice("/_lux/".length))) return;
      if (readOnly && pathname !== "/" && !pathname.startsWith("/_lux/") && publicFiles.serve(req, res, pathname.slice(1))) return;

      await writeResponse(req, res, await app.handle(inc));
    } catch (err) {
      console.error("[LUX]", err);
      send(res, 500, "Erreur serveur");
    }
  }

  function liveReload(req: IncomingMessage, res: ServerResponse) {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    res.write(": ok\n\n");
    reloadClients.add(res);
    req.on("close", () => reloadClients.delete(res));
  }

  const server = createHttpServer((req, res) => void handle(req, res));
  // Protection contre les attaques par lenteur (Slowloris) et les en-têtes géants.
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 100;

  return {
    server,
    config: cfg,
    app,
    handle,
    reload() {
      manifest = readManifest();
      app.reset();
      for (const c of reloadClients) c.write("data: reload\n\n");
    },
  };
}
