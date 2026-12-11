// Styles : Sass (.scss, .sass), LESS (.less) et PostCSS (Tailwind, autoprefixer…).
// Rien à régler : importe le fichier, LUX le compile. Il suffit d'installer l'outil :
//   npm install -D sass        → import "./globals.scss"
//   npm install -D less        → import "./theme.less"
//   postcss.config.mjs         → appliqué à tout le CSS (ex. Tailwind : @tailwindcss/postcss)
// Le CSS obtenu passe ensuite par esbuild : regroupé, minifié, avec empreinte (cache d'un an).
// Les CSS Modules marchent aussi : fichier.module.css → classes uniques.
// Corail (fichiers .corail) : le style de LUX en mots simples → CSS pur + un composant par bloc.

import type * as esbuild from "esbuild";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { compilerCorail, CorailErreur, couleursDe, moduleCorail, typesCorail, type CorailResultat } from "../corail/compile.js";
import { pathToFileURL } from "node:url";

const POSTCSS_CONFIGS = ["postcss.config.mjs", "postcss.config.js", "postcss.config.cjs"];

/** Charge un outil installé dans le projet, ou explique comment l'installer. */
async function tool<T>(root: string, name: string, why: string): Promise<T> {
  const req = createRequire(join(root, "package.json"));
  let path: string;
  try {
    path = req.resolve(name);
  } catch {
    throw new Error(`LUX : ${why} demande « ${name} ». Installe-le : npm install -D ${name}`);
  }
  const mod = await import(pathToFileURL(path).href);
  return (mod.default ?? mod) as T;
}

type Postcss = (plugins: unknown[]) => { process(css: string, o: { from: string }): Promise<{ css: string; messages: { type: string; file?: string }[] }> };

/** Plugins PostCSS du projet (postcss.config.*), ou null. */
async function postcssRunner(root: string): Promise<((css: string, from: string) => Promise<{ css: string; deps: string[] }>) | null> {
  const file = POSTCSS_CONFIGS.map((f) => join(root, f)).find(existsSync);
  if (!file) return null;
  const postcss = await tool<Postcss>(root, "postcss", file.split(/[\\/]/).pop()!);
  const config = (await import(pathToFileURL(file).href)).default ?? {};
  const req = createRequire(join(root, "package.json"));
  // plugins: { "nom-du-plugin": options } ou [plugin(), …]
  const plugins = Array.isArray(config.plugins)
    ? config.plugins
    : await Promise.all(
        Object.entries(config.plugins ?? {}).map(async ([name, opts]) => {
          const p = await import(pathToFileURL(req.resolve(name)).href);
          const fn = p.default ?? p;
          return opts === false ? null : fn(opts === true ? {} : opts);
        }),
      );
  const runner = postcss(plugins.filter(Boolean));
  return async (css, from) => {
    const r = await runner.process(css, { from });
    return { css: r.css, deps: r.messages.filter((m) => m.type === "dependency" && m.file).map((m) => m.file!) };
  };
}

// Corail : résultat de la dernière compilation de chaque fichier (le serveur et le navigateur
// en ont besoin tous les deux ; le CSS et le module JS aussi).
const corailCache = new Map<string, { source: string; r: CorailResultat }>();
const corailAvertis = new Map<string, string>();
/** Liste des composants et variantes d'un fichier .corail (si elle ne change pas, seul le CSS a changé). */
export function corailForme(file: string): string | undefined {
  const c = corailCache.get(resolve(file));
  return c && JSON.stringify(c.r.blocs.map((b) => [b.composant, b.balise, b.variantes.map((v) => v.prop)]));
}

/** Couleurs du thème déclarées dans tous les .corail du projet (bloc « couleurs »). */
function couleursProjet(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    let list: import("node:fs").Dirent[];
    try { list = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      if (e.isDirectory()) { if (!/^(node_modules|\.|public$)/.test(e.name)) walk(join(dir, e.name)); }
      else if (e.name.endsWith(".corail")) Object.assign(out, couleursDe(readFileSync(join(dir, e.name), "utf8")));
    }
  };
  walk(root);
  return out;
}

function corail(root: string, path: string): CorailResultat {
  const source = readFileSync(path, "utf8");
  const couleurs = couleursProjet(root), cle = source + "\0" + JSON.stringify(couleurs);
  const hit = corailCache.get(path);
  if (hit && hit.source === cle) return hit.r;
  const id = relative(root, path).split(sep).join("/");
  const r = compilerCorail(source, { fichier: id, id, couleurs });
  corailCache.set(path, { source: cle, r });
  // Avertissements (contraste…) : affichés une fois, puis seulement s'ils changent.
  const txt = r.avertissements.map((a) => `  ⚠️  Corail ${id}:${a.ligne} — ${a.texte}`).join("\n");
  if (txt !== (corailAvertis.get(path) ?? "")) { corailAvertis.set(path, txt); if (txt) console.warn(txt); }
  // Types pour l'éditeur (VS Code propose les composants et leurs variantes) : écrits seulement s'ils changent.
  const dts = `${path}.d.ts`, types = typesCorail(r);
  try {
    if (!existsSync(dts) || readFileSync(dts, "utf8") !== types) writeFileSync(dts, types);
  } catch {
    // Dossier en lecture seule (build en conteneur) : les types ne servent qu'à l'éditeur.
  }
  return r;
}

export function cssPlugin(root: string): esbuild.Plugin {
  return {
    name: "lux-css",
    async setup(b) {
      const post = await postcssRunner(root);

      // Corail : le fichier devient un module JS (classes + composants) qui importe son CSS
      // (le même fichier, avec le suffixe « ?corail.css », chargé comme CSS).
      b.onResolve({ filter: /\.corail\?corail\.css$/ }, (args) => ({ path: args.path.replace(/\?corail\.css$/, ""), suffix: "?corail.css" }));
      b.onLoad({ filter: /\.corail$/ }, (args) => {
        try {
          const r = corail(root, args.path);
          if (args.suffix === "?corail.css") return { contents: r.css, loader: "css", resolveDir: dirname(args.path), watchFiles: [args.path] };
          return { contents: moduleCorail(r, `${args.path}?corail.css`), loader: "js", resolveDir: dirname(args.path), watchFiles: [args.path] };
        } catch (e) {
          if (e instanceof CorailErreur) return { errors: [{ text: `Corail : ${e.message}`, location: { file: args.path, line: e.ligne, column: 0, lineText: readFileSync(args.path, "utf8").split(/\r?\n/)[e.ligne - 1] ?? "" } }] };
          throw e;
        }
      });

      // @import "@fontsource/inter/latin-400.css" ou url(paquet/…) : résolu dans node_modules
      // (le build serveur laisse les paquets de côté ; pour le CSS il faut les inclure).
      b.onResolve({ filter: /^[^./]/ }, (args) => {
        if (args.kind !== "import-rule" && args.kind !== "url-token") return undefined;
        if (/^(https?:|data:|#)/.test(args.path)) return { path: args.path, external: true };
        try {
          return { path: createRequire(join(args.resolveDir || root, "x.js")).resolve(args.path) };
        } catch {
          const direct = join(root, "node_modules", args.path);
          return existsSync(direct) ? { path: direct } : undefined;
        }
      });

      // url(/images/fond.png) dans le CSS : fichier de public/, laissé tel quel.
      b.onResolve({ filter: /^\// }, (args) => (args.kind === "url-token" || args.kind === "import-rule" ? { path: args.path, external: true } : undefined));

      // Sass / SCSS
      b.onLoad({ filter: /\.s[ac]ss$/ }, async (args) => {
        const sass = await tool<{ compileAsync(p: string, o: object): Promise<{ css: string; loadedUrls: URL[] }> }>(root, "sass", args.path.split(/[\\/]/).pop()!);
        const out = await sass.compileAsync(args.path, { loadPaths: [dirname(args.path), join(root, "node_modules")], style: "expanded" });
        const css = post ? await post(out.css, args.path) : { css: out.css, deps: [] };
        return {
          contents: css.css,
          loader: args.path.includes(".module.") ? "local-css" : "css",
          resolveDir: dirname(args.path),
          watchFiles: [...out.loadedUrls.filter((u) => u.protocol === "file:").map((u) => decodeURIComponent(u.pathname)), ...css.deps],
        };
      });

      // LESS
      b.onLoad({ filter: /\.less$/ }, async (args) => {
        const less = await tool<{ render(c: string, o: object): Promise<{ css: string; imports: string[] }> }>(root, "less", args.path.split(/[\\/]/).pop()!);
        const out = await less.render(readFileSync(args.path, "utf8"), { filename: args.path, paths: [dirname(args.path), join(root, "node_modules")] });
        const css = post ? await post(out.css, args.path) : { css: out.css, deps: [] };
        return {
          contents: css.css,
          loader: args.path.includes(".module.") ? "local-css" : "css",
          resolveDir: dirname(args.path),
          watchFiles: [...out.imports, ...css.deps],
        };
      });

      // CSS ordinaire : PostCSS seulement si le projet en a un (sinon esbuild seul, plus rapide).
      if (post) {
        b.onLoad({ filter: /\.css$/ }, async (args) => {
          if (args.path.includes("node_modules")) return undefined;
          const css = await post(readFileSync(args.path, "utf8"), args.path);
          return { contents: css.css, loader: args.path.endsWith(".module.css") ? "local-css" : "css", resolveDir: dirname(args.path), watchFiles: css.deps };
        });
      }
    },
  };
}

// Images, polices, médias appelés par le CSS (url(./motif.svg), polices @fontsource…) ou
// importés dans le code (import logo from "./logo.png") : copiés dans /_lux/assets/ avec une
// empreinte dans le nom (cache d'un an, nouveau nom à chaque modification).
const ASSET = /\.(png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot|mp4|webm|mp3|wav|ogg|pdf)([?#].*)?$/i;

export function assetPlugin(root: string, outDir: string): esbuild.Plugin {
  const done = new Map<string, string>();
  const copy = (file: string): string => {
    let url = done.get(file);
    if (url) return url;
    const buf = readFileSync(file);
    const ext = extname(file);
    const hash = createHash("sha256").update(buf).digest("base64url").replace(/[-_]/g, "").slice(0, 8).toUpperCase();
    const name = `${basename(file, ext).replace(/[^A-Za-z0-9._-]+/g, "_")}-${hash}${ext.toLowerCase()}`;
    mkdirSync(outDir, { recursive: true });
    const target = join(outDir, name);
    if (!existsSync(target)) writeFileSync(target, buf);
    url = `/_lux/assets/${name}`;
    done.set(file, url);
    return url;
  };
  return {
    name: "lux-assets",
    setup(b) {
      b.onResolve({ filter: ASSET }, (args) => {
        if (/^(https?:|data:|\/)/.test(args.path)) return undefined; // adresse externe ou de public/ : gérée ailleurs
        const clean = args.path.replace(/[?#].*$/, "");
        let full: string;
        try {
          full = clean.startsWith(".") ? resolve(args.resolveDir, clean) : createRequire(join(args.resolveDir || root, "x.js")).resolve(clean);
        } catch {
          return undefined;
        }
        if (!existsSync(full)) return undefined;
        // Dans le CSS : l'adresse finale directement. Dans le code : un module qui l'exporte.
        if (args.kind === "url-token") return { path: copy(full) + args.path.slice(clean.length), external: true };
        return { path: full, namespace: "lux-asset" };
      });
      b.onLoad({ filter: /.*/, namespace: "lux-asset" }, (args) => ({ contents: `export default ${JSON.stringify(copy(args.path))};`, loader: "js" }));
    },
  };
}
