// Compilation de l'appli avec esbuild, en deux passes :
//  1. serveur : pages, layouts et routes API → .lux/server (Node)
//  2. client  : composants "use client" (îlots) + script de démarrage → .lux/client (navigateur)
// Le résultat est décrit dans .lux/manifest.json, lu par le serveur.

import * as esbuild from "esbuild";
import { createHash } from "node:crypto";
import { brotliCompressSync, constants as zlib, gzipSync } from "node:zlib";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scanApp, type RouteEntry } from "./router.js";
import { checkProject, findSecrets, printFindings } from "./check.js";

/** Dossier des fichiers compilés de LUX (dist/). */
const LIB = dirname(fileURLToPath(import.meta.url));

export interface Manifest {
  buildId: string;
  dev: boolean;
  routes: RouteEntry[];
  notFound?: string;
  rootLayout?: string;
  /** nom de sortie (page ou layout) → feuilles de style à charger */
  css: Record<string, string[]>;
  /** îlot → URL de son JS (avec empreinte) */
  islands: Record<string, string>;
  /** URL du script de démarrage (avec empreinte) */
  boot?: string;
  /** fichier JS client → fichiers qu'il importe (pour tout précharger d'un coup) */
  deps: Record<string, string[]>;
}

export interface BuildOptions {
  root: string;
  dev?: boolean;
}

// Repère la directive "use client" en tête de fichier (après d'éventuels commentaires).
const USE_CLIENT = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["']use client["']/;
const SOURCE = /\.(tsx|ts|jsx|js)$/;
const IGNORED_DIRS = new Set(["node_modules", "public", "dist"]);

/** Identifiant stable d'un îlot, tiré de son chemin : components/Counter.tsx → components_Counter */
export function islandId(root: string, file: string): string {
  return relative(root, file)
    .replace(SOURCE, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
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

// Redirige les imports "@toufatech/lux" vers la bonne version (serveur ou navigateur).
function luxResolver(target: "server" | "client"): esbuild.Plugin {
  const base = target === "server" ? LIB : join(LIB, "client");
  return {
    name: "lux-resolve",
    setup(b) {
      b.onResolve({ filter: /^@toufatech\/lux(\/.*)?$/ }, (args) => {
        const sub = args.path.slice("@toufatech/lux".length);
        if (sub === "") return { path: join(base, "index.js") };
        if (sub === "/jsx-runtime" || sub === "/jsx-dev-runtime") return { path: join(base, "jsx-runtime.js") };
        if (sub === "/server-only") {
          if (target === "server") return { path: join(LIB, "server-only.js") };
          return { errors: [{ text: `LUX 🔒 : ${args.importer} est réservé au serveur (server-only) mais il est importé par un composant "use client". Il finirait dans le JavaScript public.` }] };
        }
        return { errors: [{ text: `LUX : import inconnu « ${args.path} »` }] };
      });
    },
  };
}

// Côté serveur, un fichier "use client" est remplacé par une enveloppe qui
// le rend en HTML puis le marque comme îlot à réactiver dans le navigateur.
function useClientOnServer(root: string): esbuild.Plugin {
  return {
    name: "lux-use-client",
    setup(b) {
      b.onLoad({ filter: SOURCE }, (args) => {
        if (args.path.includes("node_modules") || args.suffix === "?lux-real") return undefined;
        const code = readFileSync(args.path, "utf8");
        if (!USE_CLIENT.test(code)) return undefined;
        const id = islandId(root, args.path);
        return {
          contents:
            `import C from ${JSON.stringify(args.path + "?lux-real")};\n` +
            `import { island } from ${JSON.stringify(join(LIB, "render.js"))};\n` +
            `export default island(${JSON.stringify(id)}, C);\n`,
          loader: "js",
          resolveDir: dirname(args.path),
        };
      });
      // Le vrai fichier, chargé par l'enveloppe ci-dessus.
      b.onResolve({ filter: /\?lux-real$/ }, (args) => ({
        path: args.path.replace(/\?lux-real$/, ""),
        suffix: "?lux-real",
      }));
      b.onLoad({ filter: SOURCE }, (args) => {
        if (args.suffix !== "?lux-real") return undefined;
        // JSX accepté aussi dans les fichiers .js (comme Next.js).
        const ext = (extname(args.path) === ".js" ? "jsx" : extname(args.path).slice(1)) as esbuild.Loader;
        return { contents: readFileSync(args.path, "utf8"), loader: ext, resolveDir: dirname(args.path) };
      });
    },
  };
}

// Côté navigateur : bloque les fichiers serveur et les variables d'environnement privées.
function clientGuard(root: string): esbuild.Plugin {
  return {
    name: "lux-client-guard",
    setup(b) {
      b.onLoad({ filter: SOURCE }, (args) => {
        if (args.path.includes("node_modules") || !args.path.startsWith(root)) return undefined;
        const rel = relative(root, args.path);
        if (/\.server\.(tsx|ts|jsx|js)$/.test(args.path)) {
          return { errors: [{ text: `LUX 🔒 : ${rel} est un fichier serveur (.server) importé dans un composant "use client". Il finirait dans le JavaScript public.` }] };
        }
        const code = readFileSync(args.path, "utf8");
        const env = code.match(/process\.env\.(?!LUX_PUBLIC_|NODE_ENV\b)([A-Za-z_][A-Za-z0-9_]*)/);
        if (env) {
          return { errors: [{ text: `LUX 🔒 : ${rel} lit process.env.${env[1]} dans le navigateur. Seules les variables qui commencent par LUX_PUBLIC_ y sont disponibles (les autres restent secrètes côté serveur).` }] };
        }
        return undefined;
      });
    },
  };
}

/** Variables publiques LUX_PUBLIC_* injectées dans le JS du navigateur (comme NEXT_PUBLIC_*). */
function publicEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (k.startsWith("LUX_PUBLIC_") && v !== undefined) out[`process.env.${k}`] = JSON.stringify(v);
  }
  return out;
}

const shared = (dev: boolean): esbuild.BuildOptions => ({
  bundle: true,
  splitting: true,
  format: "esm",
  jsx: "automatic",
  jsxImportSource: "@toufatech/lux",
  chunkNames: "chunks/[name]-[hash]",
  metafile: true,
  logLevel: "silent",
  sourcemap: dev ? "linked" : false,
  // JavaScript ou TypeScript au choix : JSX accepté dans .js et .jsx comme dans .tsx.
  loader: { ".js": "jsx" },
  define: { "process.env.NODE_ENV": JSON.stringify(dev ? "development" : "production") },
});

/** Compile l'appli. Lève une erreur lisible si le code ne compile pas.
 *  Build atomique : on compile dans .lux-next, puis on remplace .lux d'un coup.
 *  Si la compilation échoue, l'ancienne version reste en ligne. */
export async function build({ root, dev = false }: BuildOptions): Promise<Manifest> {
  root = resolve(root);
  const appDir = join(root, "app");
  if (!existsSync(appDir)) throw new Error(`LUX : dossier app/ introuvable dans ${root}`);
  const out = join(root, ".lux-next");
  rmSync(out, { recursive: true, force: true });
  try {
    const manifest = await compile(root, appDir, out, dev);
    const live = join(root, ".lux");
    const old = join(root, ".lux-old");
    rmSync(old, { recursive: true, force: true });
    if (existsSync(live)) renameSync(live, old);
    renameSync(out, live);
    rmSync(old, { recursive: true, force: true });
    return manifest;
  } catch (e) {
    rmSync(out, { recursive: true, force: true });
    throw e;
  }
}

async function compile(root: string, appDir: string, out: string, dev: boolean): Promise<Manifest> {

  // LUX Check : contrôle de sécurité du code avant de compiler.
  const errors = printFindings(checkProject(root));
  if (errors > 0) throw new Error(`LUX Check : ${errors} erreur(s) de sécurité à corriger avant de compiler.`);

  const scan = scanApp(appDir);

  // 1. Serveur
  const server = await esbuild.build({
    ...shared(dev),
    absWorkingDir: root,
    entryPoints: scan.entries,
    outdir: join(out, "server"),
    platform: "node",
    target: "node20",
    packages: "external",
    plugins: [luxResolver("server"), useClientOnServer(root)],
  });

  // Feuilles de style importées par les layouts et pages : copiées côté client
  // avec une empreinte dans le nom (mise en cache longue durée possible).
  const css: Record<string, string[]> = {};
  mkdirSync(join(out, "client", "css"), { recursive: true });
  for (const name of Object.keys(scan.entries)) {
    const meta = server.metafile!.outputs[relative(root, join(out, "server", name + ".js"))];
    if (!meta?.cssBundle) continue;
    const src = join(root, meta.cssBundle);
    const hash = createHash("sha256").update(readFileSync(src)).digest("hex").slice(0, 10);
    const file = `${name.replace(/[^A-Za-z0-9]+/g, "_")}-${hash}.css`;
    copyFileSync(src, join(out, "client", "css", file));
    css[name] = [`/_lux/css/${file}`];
  }

  // 2. Client (seulement s'il y a des îlots)
  // Accélération : chaque fichier porte une empreinte de son contenu
  // (Counter-K3J2.js) → le navigateur le garde en cache un an et ne le
  // retélécharge que s'il a vraiment changé.
  const clientFiles = findClientFiles(root);
  const islands: Record<string, string> = {};
  const deps: Record<string, string[]> = {};
  let boot: string | undefined;
  if (clientFiles.length > 0) {
    const bootSrc = join(LIB, "client", "boot.js");
    const entries: Record<string, string> = { boot: bootSrc };
    const idByFile = new Map<string, string>();
    for (const f of clientFiles) {
      const id = islandId(root, f);
      entries[`islands/${id}`] = f;
      idByFile.set(resolve(f), id);
    }
    const client = await esbuild.build({
      ...shared(dev),
      absWorkingDir: root,
      entryPoints: entries,
      outdir: join(out, "client"),
      entryNames: "[dir]/[name]-[hash]",
      platform: "browser",
      // Compatibilité large : Safari 15+ (iPhone iOS 15, 2021), Firefox 78+, Chrome/Edge 88+.
      target: ["es2020", "safari15", "firefox78", "chrome88", "edge88"],
      minify: !dev,
      define: { ...shared(dev).define, ...publicEnv() },
      plugins: [luxResolver("client"), clientGuard(root)],
    });
    // Dernier filet : aucune clé secrète ne doit se trouver dans le JS public.
    for (const file of Object.keys(client.metafile!.outputs)) {
      if (!file.endsWith(".js")) continue;
      const leaks = findSecrets(readFileSync(resolve(root, file), "utf8"));
      if (leaks.length) {
        throw new Error(`LUX 🔒 : ${leaks[0].name} trouvée dans le JavaScript public (${relative(root, resolve(root, file))}). Build annulé pour ne pas la publier.`);
      }
    }
    const toUrl = (file: string) => "/_lux/" + relative(join(out, "client"), resolve(root, file)).split("\\").join("/");
    for (const [file, meta] of Object.entries(client.metafile!.outputs)) {
      if (!meta.entryPoint || !file.endsWith(".js")) continue;
      const url = toUrl(file);
      // Imports statiques (chunks partagés) : préchargés en même temps que le fichier.
      deps[url] = meta.imports.filter((i) => i.kind === "import-statement").map((i) => toUrl(i.path));
      const src = resolve(root, meta.entryPoint);
      if (src === bootSrc) boot = url;
      const id = idByFile.get(src);
      if (id) islands[id] = url;
    }
  }

  // Accélération : fichiers JS et CSS pré-compressés (Brotli + gzip) une fois pour
  // toutes au build, au lieu de les compresser à chaque visite.
  if (!dev) precompress(join(out, "client"));

  const manifest: Manifest = {
    buildId: Date.now().toString(36),
    dev,
    routes: scan.routes,
    notFound: scan.notFound,
    rootLayout: scan.rootLayout,
    css,
    islands,
    boot,
    deps,
  };
  writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
  // Le code serveur compilé est en modules ES : on le déclare pour que Node
  // le charge directement, sans essai/erreur (plus rapide, et aucun avertissement).
  writeFileSync(join(out, "server", "package.json"), '{"type":"module"}\n');
  return manifest;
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
