// Adaptateur Node.js : branche le cœur de LUX (app.ts) sur un serveur HTTP Node.
// Il gère ce qui est propre à Node : fichiers sur disque, optimisation d'images,
// compression, rechargement automatique en développement. Tout le reste passe par
// le cœur, commun à Node, Vercel et Cloudflare.
//
// Ordre de traitement d'une requête :
//   1. contrôles du cœur (guard) → URL, méthode, Host, LUX Shield
//   2. /_lux/reload (dev), /_lux/image, /_lux/… (fichiers compilés), public/…
//   3. cœur (app.handle) → SEO, routes API, pages, actions, 404

import { realpathSync, existsSync, readFileSync } from "node:fs";
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { OUT, type Manifest } from "../build/manifest.js";
import { resolveConfig } from "../config/config.js";
import type { ResolvedConfig } from "../config/types.js";
export { nodeIncoming, writeResponse } from "./node-io.js";
import { productionWarnings, SECURITY_HEADERS } from "../security/headers.js";
import { createApp, type LuxApp, type Module } from "./app.js";
import { send } from "./http.js";
import { nodeIncoming, writeResponse } from "./node-io.js";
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
  /** Dev : prévient les pages ouvertes. "css" = remplace les styles sans recharger. */
  reload(kind?: "full" | "css"): void;
  /** Dev : erreur de compilation à afficher dans le navigateur (null = corrigée). */
  setBuildError(message: string | null): void;
  /** Gestionnaire Node brut (req, res) : pour l'intégrer à un autre serveur, Vercel, ou les tests. */
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>;
}

export function createLuxServer({ root, dev = false, config }: LuxServerOptions): LuxServer {
  root = existsSync(resolve(root)) ? realpathSync(resolve(root)) : resolve(root); // chemin réel (macOS : /var → /private/var)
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
  let buildError: string | null = null;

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
      // Dev : erreur de compilation affichée dans la page, qui se recharge seule une fois corrigée.
      if (dev && buildError && (req.headers.accept ?? "").includes("text/html")) return devErrorPage(res, buildError);
      if (pathname === "/_lux/image" && readOnly) return await images.handle(req, res, inc.url);
      if (pathname.startsWith("/_lux/") && compiled.serve(req, res, pathname.slice("/_lux/".length))) return;
      if (readOnly && pathname !== "/" && !pathname.startsWith("/_lux/") && publicFiles.serve(req, res, pathname.slice(1))) return;

      await writeResponse(req, res, await app.handle(inc));
    } catch (err) {
      console.error("[LUX]", err);
      send(res, 500, "Erreur serveur");
    }
  }

  function devErrorPage(res: ServerResponse, message: string) {
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    res.writeHead(500, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Erreur de compilation</title>
<style>body{margin:0;font:16px/1.6 system-ui,sans-serif;background:#1c1917;color:#fafaf9}main{max-width:960px;margin:0 auto;padding:40px 24px}h1{font-size:26px;margin:0 0 6px;color:#ff8a8a}p{color:#d6d3d1;margin:0 0 20px}pre{background:#292524;border-left:4px solid #e63946;padding:18px 20px;border-radius:10px;overflow:auto;white-space:pre-wrap;font:14px/1.6 ui-monospace,monospace}</style>
<main><h1>Erreur de compilation</h1><p>Corrige le fichier indiqué et enregistre : la page se rechargera toute seule.</p><pre>${esc(message)}</pre></main>
<script>new EventSource("/_lux/reload").onmessage=function(){location.reload()}</script></html>`);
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
    reload(kind: "full" | "css" = "full") {
      manifest = readManifest();
      app.reset();
      buildError = null;
      for (const c of reloadClients) c.write(`data: ${kind === "css" ? "css" : "reload"}\n\n`);
    },
    setBuildError(message: string | null) {
      buildError = message;
      for (const c of reloadClients) c.write("data: reload\n\n");
    },
  };
}
