// Compilation de l'appli avec esbuild :
//   0. LUX Check   → contrôle de sécurité du code
//   1. serveur     → pages, layouts, routes API dans .lux/server (Node)
//   2. CSS         → copié avec empreinte dans .lux/client/css
//   3. navigateur  → îlots "use client" + démarrage dans .lux/client
//   4. finitions   → pré-compression, manifest.json
// Build atomique : tout est produit dans .lux-next puis remplace .lux d'un coup.

import * as esbuild from "esbuild";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { brotliCompressSync, constants as zlib, gzipSync } from "node:zlib";
import { resolveConfig, type ResolvedConfig } from "../config/config.js";
import { scanApp } from "../router/router.js";
import { checkProject, findSecrets, printFindings } from "../security/check.js";
import { OUT, type Manifest } from "./manifest.js";
import { assetPlugin, cssPlugin } from "./css.js";
import { clientGuard, islandId, luxResolver, publicEnv, RUNTIME, SOURCE, useClientOnServer, USE_CLIENT } from "./plugins.js";

export type { Manifest } from "./manifest.js";

export interface BuildOptions {
  root: string;
  dev?: boolean;
  /** Réglages (sinon : valeurs par défaut + variables d'environnement) */
  config?: ResolvedConfig;
}

const IGNORED_DIRS = new Set(["node_modules", "public", "dist"]);

/** Compile l'appli. Si la compilation échoue, l'ancienne version reste en ligne. */
export async function build({ root, dev = false, config }: BuildOptions): Promise<Manifest> {
  // Chemin réel : sur macOS, /var est un raccourci vers /private/var. Sans ça, les
  // contrôles « ce fichier est-il dans le projet ? » échouent et les garde-fous sautent.
  root = existsSync(resolve(root)) ? realpathSync(resolve(root)) : resolve(root);
  const cfg = config ?? resolveConfig();
  if (!existsSync(join(root, "app"))) throw new Error(`LUX : dossier app/ introuvable dans ${root}`);
  const next = join(root, OUT.next);
  rmSync(next, { recursive: true, force: true });
  try {
    const manifest = await compile(root, next, dev, cfg);
    const live = join(root, OUT.live);
    const old = join(root, OUT.old);
    rmSync(old, { recursive: true, force: true });
    if (existsSync(live)) renameSync(live, old);
    renameSync(next, live);
    rmSync(old, { recursive: true, force: true });
    return manifest;
  } catch (e) {
    rmSync(next, { recursive: true, force: true });
    throw e;
  }
}

const common = (dev: boolean, cfg: ResolvedConfig): esbuild.BuildOptions => ({
  bundle: true,
  splitting: true,
  format: "esm",
  jsx: "automatic",
  jsxImportSource: "@toufatech/lux",
  chunkNames: "chunks/[name]-[hash]",
  metafile: true,
  logLevel: "silent",
  sourcemap: dev || cfg.build.sourcemap ? "linked" : false,
  // JavaScript ou TypeScript au choix : JSX accepté dans .js et .jsx comme dans .tsx.
  loader: { ".js": "jsx" },
  define: { "process.env.NODE_ENV": JSON.stringify(dev ? "development" : "production") },
});

async function compile(root: string, out: string, dev: boolean, cfg: ResolvedConfig): Promise<Manifest> {
  // 0. LUX Check : contrôle de sécurité du code avant de compiler.
  const errors = printFindings(checkProject(root));
  if (errors > 0) throw new Error(`LUX Check : ${errors} erreur(s) de sécurité à corriger avant de compiler.`);

  const scan = scanApp(join(root, "app"));

  // 1. Serveur
  const server = await esbuild.build({
    ...common(dev, cfg),
    absWorkingDir: root,
    entryPoints: scan.entries,
    outdir: join(out, "server"),
    platform: "node",
    target: "node20",
    packages: "external",
    plugins: [luxResolver("server"), useClientOnServer(root), assetPlugin(root, join(out, "client", "assets")), cssPlugin(root)],
  });
  // Le code serveur est en modules ES : Node le charge directement, sans essai/erreur.
  writeFileSync(join(out, "server", "package.json"), '{"type":"module"}\n');

  // 2. CSS importé par les layouts et pages, avec empreinte (cache d'un an), minifié en production.
  const { css, cssText } = await copyCss(root, out, Object.keys(scan.entries), server.metafile!, dev, cfg);

  // 3. Navigateur
  const client = await compileClient(root, out, dev, cfg);

  // 4. Fichiers pré-compressés (Brotli + gzip) une fois pour toutes.
  if (!dev) precompress(join(out, "client"));

  const manifest: Manifest = {
    buildId: Date.now().toString(36),
    dev,
    routes: scan.routes,
    notFound: scan.notFound,
    rootLayout: scan.rootLayout,
    middleware: scan.middleware,
    rootError: scan.rootError,
    css,
    cssText,
    ...client,
  };
  writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
  return manifest;
}

async function copyCss(root: string, out: string, names: string[], meta: esbuild.Metafile, dev: boolean, cfg: ResolvedConfig) {
  const css: Record<string, string[]> = {};
  const cssText: Record<string, string> = {};
  mkdirSync(join(out, "client", "css"), { recursive: true });
  for (const name of names) {
    // Clés du métafichier esbuild toujours avec « / », y compris sous Windows.
    const output = meta.outputs[relative(root, join(out, "server", name + ".js")).split("\\").join("/")];
    if (!output?.cssBundle) continue;
    const src = join(root, output.cssBundle);
    let text = readFileSync(src, "utf8");
    // Production : CSS réduit (espaces, commentaires) et adapté aux navigateurs visés.
    if (!dev) {
      const targets = cfg.build.browsers.filter((b) => !b.startsWith("es"));
      text = (await esbuild.transform(text, { loader: "css", minify: true, target: targets })).code;
    }
    const hash = createHash("sha256").update(text).digest("hex").slice(0, 10);
    const file = `${name.replace(/[^A-Za-z0-9]+/g, "_")}-${hash}.css`;
    writeFileSync(join(out, "client", "css", file), text);
    css[name] = [`/_lux/css/${file}`];
    // Contenu gardé dans le manifeste (jusqu'à 64 Ko) pour pouvoir l'inclure dans la page.
    if (text.length <= 65_536) cssText[css[name][0]] = text;
  }
  return { css, cssText };
}

/** Compile les îlots. Chaque fichier porte une empreinte (Counter-K3J2.js). */
async function compileClient(root: string, out: string, dev: boolean, cfg: ResolvedConfig) {
  const islands: Record<string, string> = {};
  const deps: Record<string, string[]> = {};
  let boot: string | undefined;
  const clientFiles = findClientFiles(root);
  if (clientFiles.length === 0) return { islands, deps, boot };

  const entries: Record<string, string> = { boot: RUNTIME.boot };
  const idByFile = new Map<string, string>();
  for (const f of clientFiles) {
    const id = islandId(root, f);
    entries[`islands/${id}`] = f;
    idByFile.set(resolve(f), id);
  }
  const base = common(dev, cfg);
  const result = await esbuild.build({
    ...base,
    absWorkingDir: root,
    entryPoints: entries,
    outdir: join(out, "client"),
    entryNames: "[dir]/[name]-[hash]",
    platform: "browser",
    target: cfg.build.browsers,
    minify: !dev,
    define: { ...base.define, ...publicEnv() },
    plugins: [luxResolver("client"), clientGuard(root), assetPlugin(root, join(out, "client", "assets")), cssPlugin(root)],
  });

  // Dernier filet : aucune clé secrète ne doit se trouver dans le JS public.
  for (const file of Object.keys(result.metafile!.outputs)) {
    if (!file.endsWith(".js")) continue;
    const leaks = findSecrets(readFileSync(resolve(root, file), "utf8"));
    if (leaks.length) {
      throw new Error(`LUX 🔒 : ${leaks[0].name} trouvée dans le JavaScript public (${relative(root, resolve(root, file))}). Build annulé pour ne pas la publier.`);
    }
  }

  const toUrl = (file: string) => "/_lux/" + relative(join(out, "client"), resolve(root, file)).split("\\").join("/");
  for (const [file, meta] of Object.entries(result.metafile!.outputs)) {
    if (!meta.entryPoint || !file.endsWith(".js")) continue;
    const url = toUrl(file);
    // Imports statiques (chunks partagés) : préchargés en même temps que le fichier.
    deps[url] = meta.imports.filter((i) => i.kind === "import-statement").map((i) => toUrl(i.path));
    const src = resolve(root, meta.entryPoint);
    if (src === RUNTIME.boot) boot = url;
    const id = idByFile.get(src);
    if (id) islands[id] = url;
  }
  return { islands, deps, boot };
}

/** Liste tous les fichiers "use client" du projet. */
function findClientFiles(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name.startsWith(".") || IGNORED_DIRS.has(name)) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (SOURCE.test(name) && USE_CLIENT.test(readFileSync(full, "utf8"))) found.push(full);
    }
  };
  walk(root);
  return found;
}

function precompress(dir: string) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) precompress(full);
    else if (/\.(js|css|svg|json)$/.test(name) && statSync(full).size > 1024) {
      const data = readFileSync(full);
      writeFileSync(full + ".br", brotliCompressSync(data, { params: { [zlib.BROTLI_PARAM_QUALITY]: 11 } }));
      writeFileSync(full + ".gz", gzipSync(data, { level: 9 }));
    }
  }
}
