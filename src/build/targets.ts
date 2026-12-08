// Cibles de déploiement : après le build, on prépare les fichiers propres à chaque plateforme.
//
//   lux build --target cloudflare  → .lux/cloudflare/ (Worker + fichiers statiques) + wrangler.jsonc
//   lux build --target vercel      → .vercel/output/ (Build Output API v3 : fichiers statiques + fonction Node)
//
// Le même cœur (server/app.ts) tourne partout ; seule l'« entrée » change.

import * as esbuild from "esbuild";
import { builtinModules } from "node:module";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import type { LuxConfig, ResolvedConfig } from "../config/types.js";
import { SECURITY_HEADERS } from "../security/headers.js";
import { OUT, type Manifest } from "./manifest.js";
import { DIST } from "./plugins.js";

export type Target = "node" | "cloudflare" | "vercel" | "static";
export const TARGETS: Target[] = ["node", "cloudflare", "vercel", "static"];

const NODE_BUILTINS = [...builtinModules, ...builtinModules.map((m) => `node:${m}`)];
const js = (v: unknown) => JSON.stringify(v);
const imp = (file: string) => js(file.split("\\").join("/"));

/** Liste des modules compilés à embarquer (chargement statique : pas d'accès disque). */
function moduleMap(root: string, manifest: Manifest, fromDir: string): string {
  const names = new Set<string>();
  for (const r of manifest.routes) {
    if (r.page) names.add(r.page);
    if (r.route) names.add(r.route);
    r.layouts.forEach((l) => names.add(l));
    if (r.error) names.add(r.error);
  }
  for (const n of [manifest.notFound, manifest.rootLayout, manifest.middleware, manifest.rootError]) if (n) names.add(n);
  const lines = [...names].map((n) => {
    const file = relative(fromDir, join(root, OUT.live, "server", n + ".js"));
    return `  ${js(n)}: () => import(${imp(file.startsWith(".") ? file : "./" + file)}),`;
  });
  return `const MODULES = {\n${lines.join("\n")}\n};`;
}

/** Copie les fichiers statiques : compilés sous /_lux/ (sans .br/.gz : la plateforme compresse), puis public/. */
function copyStatic(root: string, dest: string) {
  mkdirSync(join(dest, "_lux"), { recursive: true });
  cpSync(join(root, OUT.live, "client"), join(dest, "_lux"), { recursive: true, filter: (f) => !/\.(br|gz)$/.test(f) });
  const pub = join(root, "public");
  // Fichiers cachés (.env…) jamais publiés.
  if (existsSync(pub)) cpSync(pub, dest, { recursive: true, filter: (f) => !basename(f).startsWith(".") || f === pub });
}

/** Prépare la cible demandée. Renvoie un résumé à afficher. */
export async function buildTarget(root: string, target: Target, cfg: ResolvedConfig, user: LuxConfig): Promise<string> {
  if (target === "node") return "Cible Node : lance « lux start » (ou le Dockerfile).";
  const manifest: Manifest = JSON.parse(readFileSync(join(root, OUT.live, "manifest.json"), "utf8"));
  if (target === "static") return staticSite(root, manifest, cfg);
  return target === "cloudflare" ? cloudflare(root, manifest, cfg, user) : vercel(root, manifest, cfg, user);
}

// ---------------------------------------------------------------- Site statique

async function staticSite(root: string, manifest: Manifest, cfg: ResolvedConfig): Promise<string> {
  const out = join(root, OUT.live, "static");
  rmSync(out, { recursive: true, force: true });
  copyStatic(root, out);
  const { createApp } = await import("../server/app.js");
  const { useImageLoader } = await import("../render/image-loaders.js");
  const { pathToFileURL } = await import("node:url");
  // Pas d'optimiseur d'images sur un hébergement statique : images d'origine.
  useImageLoader("none", cfg);
  // Le bouclier (jetons de formulaire, limites) n'a pas de sens sans serveur.
  const scfg: ResolvedConfig = { ...cfg, security: { ...cfg.security, shield: false } };
  const load = (n: string) => import(pathToFileURL(join(root, OUT.live, "server", n + ".js")).href);
  const app = createApp({ getManifest: () => manifest, cfg: scfg, load });
  const site = cfg.site.url ?? "https://example.com";
  const host = new URL(site).host;

  // Toutes les adresses connues : pages fixes + generateStaticParams des pages dynamiques.
  const paths: string[] = [];
  const warnings: string[] = [];
  for (const r of manifest.routes) {
    if (r.route) {
      warnings.push(`route API ${r.path} ignorée (il faut un serveur)`);
      continue;
    }
    const mod = await load(r.page!);
    if (typeof mod.action === "function") warnings.push(`${r.path} : son formulaire (action) ne marchera pas sans serveur`);
    if (r.segments.every((s) => s.type === "static")) {
      paths.push(r.path);
      continue;
    }
    if (typeof mod.generateStaticParams !== "function") {
      warnings.push(`${r.path} ignorée : ajoute generateStaticParams() pour la générer`);
      continue;
    }
    for (const params of await mod.generateStaticParams()) {
      paths.push("/" + r.segments.map((s) => (s.type === "static" ? s.value : [params[s.name]].flat().map((v) => encodeURIComponent(String(v))).join("/"))).join("/"));
    }
  }

  const get = (path: string) =>
    app.fetch(new Request(new URL(path, site), { headers: { host, "user-agent": "lux-export" } }), { ip: "127.0.0.1" });
  for (const path of paths) {
    const res = await get(path);
    if (res.status !== 200) {
      warnings.push(`${path} → ${res.status}, non exportée`);
      continue;
    }
    const file = join(out, path === "/" ? "index.html" : join(decodeURIComponent(path), "index.html"));
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, await res.text());
  }
  for (const [path, file] of [["/sitemap.xml", "sitemap.xml"], ["/robots.txt", "robots.txt"], ["/__lux_404__", "404.html"]] as const) {
    if (existsSync(join(out, file))) continue; // fourni par public/
    writeFileSync(join(out, file), await (await get(path)).text());
  }
  for (const w of warnings) console.warn(`  ⚠️  ${w}`);
  return `Site statique : ${paths.length} page(s) dans .lux/static → à envoyer sur n'importe quel hébergeur (Cloudflare Pages, GitHub Pages…)`;
}

// ---------------------------------------------------------------- Cloudflare Workers

async function cloudflare(root: string, manifest: Manifest, cfg: ResolvedConfig, user: LuxConfig): Promise<string> {
  const dir = join(root, OUT.live, "cloudflare");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  const entry = join(dir, "entry.mjs");
  writeFileSync(
    entry,
    `// Entrée Cloudflare Workers générée par LUX (ne pas modifier).
import { createApp } from ${imp(join(DIST, "server", "app.js"))};
import { resolveConfig } from ${imp(join(DIST, "config", "config.js"))};
import { useImageLoader } from ${imp(join(DIST, "render", "image-loaders.js"))};
import manifest from "../manifest.json";

const USER_CONFIG = ${js(user)};
${moduleMap(root, manifest, dir)}

let app;
export default {
  async fetch(request) {
    if (!app) {
      // process.env est rempli par Cloudflare (variables et secrets) grâce à nodejs_compat.
      const cfg = resolveConfig(USER_CONFIG);
      useImageLoader(cfg.images.loader === "cloudflare" ? "cloudflare" : "none", cfg);
      app = createApp({ getManifest: () => manifest, cfg, load: (n) => MODULES[n]() });
    }
    // IP réelle fournie par Cloudflare (impossible à falsifier).
    return app.fetch(request, { ip: request.headers.get("cf-connecting-ip") ?? "0.0.0.0" });
  },
};
`,
  );
  await esbuild.build({
    entryPoints: [entry],
    outfile: join(dir, "worker.js"),
    bundle: true,
    format: "esm",
    platform: "neutral",
    conditions: ["workerd", "worker", "browser", "import"],
    mainFields: ["module", "main"],
    target: "es2022",
    minify: true,
    absWorkingDir: root,
    external: NODE_BUILTINS,
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  });
  rmSync(entry);

  const assets = join(dir, "assets");
  copyStatic(root, assets);
  // En-têtes des fichiers statiques (les réponses du Worker ont déjà les leurs).
  const sec = Object.entries(SECURITY_HEADERS).map(([k, v]) => `  ${k}: ${v}`).join("\n");
  writeFileSync(
    join(assets, "_headers"),
    `/_lux/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/*\n${sec}\n\n/*.svg\n  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox\n`,
  );

  // wrangler.jsonc : créé une seule fois, jamais écrasé (tu peux le modifier).
  const wrangler = join(root, "wrangler.jsonc");
  if (!existsSync(wrangler)) {
    const name = projectName(root);
    writeFileSync(
      wrangler,
      `// Configuration Cloudflare Workers (générée par LUX, modifiable).
// Déployer : npx wrangler deploy      Tester en local : npx wrangler dev
// Secrets   : npx wrangler secret put LUX_SECRET
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": ${js(name)},
  "main": ".lux/cloudflare/worker.js",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "assets": { "directory": ".lux/cloudflare/assets", "binding": "ASSETS" },
  "observability": { "enabled": true }
}
`,
    );
  }
  const size = statSync(join(dir, "worker.js")).size;
  return `Cloudflare : Worker prêt (${Math.round(size / 1024)} Ko) → npx wrangler dev (local) ou npx wrangler deploy`;
}

// ---------------------------------------------------------------- Vercel (Build Output API v3)

async function vercel(root: string, manifest: Manifest, cfg: ResolvedConfig, user: LuxConfig): Promise<string> {
  const out = join(root, ".vercel", "output");
  rmSync(out, { recursive: true, force: true });
  const fn = join(out, "functions", "index.func");
  mkdirSync(fn, { recursive: true });

  const entry = join(fn, "entry.mjs");
  writeFileSync(
    entry,
    `// Fonction Vercel générée par LUX (ne pas modifier).
import { createApp } from ${imp(join(DIST, "server", "app.js"))};
import { nodeIncoming, writeResponse } from ${imp(join(DIST, "server", "node-io.js"))};
import { resolveConfig } from ${imp(join(DIST, "config", "config.js"))};
import { useImageLoader } from ${imp(join(DIST, "render", "image-loaders.js"))};
import manifest from ${imp(relative(fn, join(root, OUT.live, "manifest.json")))};

const USER_CONFIG = ${js(user)};
${moduleMap(root, manifest, fn)}

let app, cfg;
export default async function handler(req, res) {
  if (!app) {
    const base = resolveConfig(USER_CONFIG);
    // Vercel est un proxy de confiance : IP et HTTPS lus dans ses en-têtes.
    cfg = { ...base, server: { ...base.server, trustProxy: true } };
    const loader = base.images.loader ?? "vercel";
    useImageLoader(loader === "lux" ? "vercel" : loader, cfg);
    app = createApp({ getManifest: () => manifest, cfg, load: (n) => MODULES[n]() });
  }
  // Chemin d'origine transmis par le routage Vercel (toutes les pages arrivent ici).
  const u = new URL(req.url, "http://x");
  const path = u.searchParams.get("__lux_path");
  if (path !== null) {
    u.searchParams.delete("__lux_path");
    req.url = path + (u.searchParams.size ? "?" + u.searchParams : "");
  }
  await writeResponse(req, res, await app.handle(nodeIncoming(req, cfg)));
}
`,
  );
  await esbuild.build({
    entryPoints: [entry],
    outfile: join(fn, "index.mjs"),
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    absWorkingDir: root,
    external: ["sharp"],
    // Certains paquets CommonJS ont besoin de require() dans un module ES.
    banner: { js: "import { createRequire as __luxRequire } from 'node:module'; const require = __luxRequire(import.meta.url);" },
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  });
  rmSync(entry);
  writeFileSync(
    join(fn, ".vc-config.json"),
    js({ runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, supportsResponseStreaming: true }),
  );

  copyStatic(root, join(out, "static"));
  const config = {
    version: 3,
    framework: { slug: "lux", version: "0.4.0" },
    routes: [
      { src: "^/_lux/(.*)$", headers: { "Cache-Control": "public, max-age=31536000, immutable" }, continue: true },
      { src: "^/(.*)$", headers: SECURITY_HEADERS, continue: true },
      // SVG ouvert directement : bac à sable (un SVG peut contenir du script).
      { src: "^/(.*)\\.svg$", headers: { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox" }, continue: true },
      { handle: "filesystem" },
      { src: "^/(.*)$", dest: "/index?__lux_path=/$1" },
    ],
    ...((cfg.images.loader ?? "vercel") !== "none"
      ? { images: { sizes: cfg.images.widths, domains: [], formats: ["image/avif", "image/webp"], minimumCacheTTL: 2_592_000, qualities: [cfg.images.quality] } }
      : {}),
  };
  writeFileSync(join(out, "config.json"), JSON.stringify(config, null, 2));
  const size = statSync(join(fn, "index.mjs")).size;
  return `Vercel : .vercel/output prêt (fonction ${Math.round(size / 1024)} Ko) → npx vercel deploy --prebuilt`;
}

function projectName(root: string): string {
  try {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    if (pkg.name) return String(pkg.name).replace(/^@[^/]+\//, "").replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  } catch {
    /* pas de package.json */
  }
  return basename(root).replace(/[^a-z0-9-]/gi, "-").toLowerCase() || "site-lux";
}

/** Liste des fichiers d'un dossier (pour les tests et les résumés). */
export function listFiles(dir: string, base = dir): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? listFiles(f, base) : [relative(base, f)];
  });
}
