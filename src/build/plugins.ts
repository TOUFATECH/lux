// Plugins esbuild de LUX :
//   luxResolver       → "@toufatech/lux" pointe vers la version serveur ou navigateur
//   useClientOnServer → côté serveur, un fichier "use client" devient un îlot
//   clientGuard       → côté navigateur, bloque fichiers serveur et variables privées

import type * as esbuild from "esbuild";
import { readFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Racine des fichiers compilés de LUX (dist/). */
export const DIST = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Fichiers du runtime utilisés par le build. */
export const RUNTIME = {
  server: { index: join(DIST, "index.js"), jsx: join(DIST, "core", "jsx-runtime.js") },
  client: { index: join(DIST, "client", "index.js"), jsx: join(DIST, "client", "jsx-runtime.js") },
  render: join(DIST, "render", "render.js"),
  boot: join(DIST, "client", "boot.js"),
  serverOnly: join(DIST, "security", "server-only.js"),
};

/** Outils réservés au serveur : @toufatech/lux/cookies, /auth, /files, /cache. */
export const SERVER_TOOLS = ["cookies", "auth", "files", "cache"];

/** Directive "use client" en tête de fichier (après d'éventuels commentaires). */
export const USE_CLIENT = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["']use client["']/;
export const SOURCE = /\.(tsx|ts|jsx|js)$/;

/** Identifiant stable d'un îlot, tiré de son chemin : components/Counter.tsx → components_Counter */
export function islandId(root: string, file: string): string {
  return relative(root, file)
    .replace(SOURCE, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Redirige les imports "@toufatech/lux" vers la bonne version (serveur ou navigateur). */
export function luxResolver(target: "server" | "client"): esbuild.Plugin {
  const rt = RUNTIME[target];
  return {
    name: "lux-resolve",
    setup(b) {
      b.onResolve({ filter: /^@toufatech\/lux(\/.*)?$/ }, (args) => {
        const sub = args.path.slice("@toufatech/lux".length);
        if (sub === "") return { path: rt.index };
        if (sub === "/jsx-runtime" || sub === "/jsx-dev-runtime") return { path: rt.jsx };
        if (sub === "/server-only") {
          if (target === "server") return { path: RUNTIME.serverOnly };
          return { errors: [{ text: `LUX 🔒 : ${args.importer} est réservé au serveur (server-only) mais il est importé par un composant "use client". Il finirait dans le JavaScript public.` }] };
        }
        const tool = sub.slice(1);
        if (SERVER_TOOLS.includes(tool)) {
          if (target === "server") return { path: join(DIST, "tools", `${tool}.js`) };
          return { errors: [{ text: `LUX 🔒 : « ${args.path} » est réservé au serveur (pages, actions, routes API), mais ${args.importer} est un composant "use client".` }] };
        }
        return { errors: [{ text: `LUX : import inconnu « ${args.path} »` }] };
      });
    },
  };
}

/** Côté serveur : un fichier "use client" est rendu en HTML puis marqué comme îlot. */
export function useClientOnServer(root: string): esbuild.Plugin {
  return {
    name: "lux-use-client",
    setup(b) {
      b.onLoad({ filter: SOURCE }, (args) => {
        if (args.path.includes("node_modules") || args.suffix === "?lux-real") return undefined;
        const code = readFileSync(args.path, "utf8");
        if (!USE_CLIENT.test(code)) return undefined;
        return {
          contents:
            `import C from ${JSON.stringify(args.path + "?lux-real")};\n` +
            `import { island } from ${JSON.stringify(RUNTIME.render)};\n` +
            `export default island(${JSON.stringify(islandId(root, args.path))}, C);\n`,
          loader: "js",
          resolveDir: dirname(args.path),
        };
      });
      // Le vrai fichier, chargé par l'enveloppe ci-dessus.
      b.onResolve({ filter: /\?lux-real$/ }, (args) => ({ path: args.path.replace(/\?lux-real$/, ""), suffix: "?lux-real" }));
      b.onLoad({ filter: SOURCE }, (args) => {
        if (args.suffix !== "?lux-real") return undefined;
        // JSX accepté aussi dans les fichiers .js (comme Next.js).
        const loader = (extname(args.path) === ".js" ? "jsx" : extname(args.path).slice(1)) as esbuild.Loader;
        return { contents: readFileSync(args.path, "utf8"), loader, resolveDir: dirname(args.path) };
      });
    },
  };
}

/** Côté navigateur : bloque les fichiers serveur et les variables d'environnement privées. */
export function clientGuard(root: string): esbuild.Plugin {
  return {
    name: "lux-client-guard",
    setup(b) {
      b.onLoad({ filter: SOURCE }, (args) => {
        if (args.path.includes("node_modules") || !args.path.startsWith(root)) return undefined;
        const rel = relative(root, args.path);
        if (/\.server\.(tsx|ts|jsx|js)$/.test(args.path)) {
          return { errors: [{ text: `LUX 🔒 : ${rel} est un fichier serveur (.server) importé dans un composant "use client". Il finirait dans le JavaScript public.` }] };
        }
        const env = readFileSync(args.path, "utf8").match(/process\.env\.(?!LUX_PUBLIC_|NODE_ENV\b)([A-Za-z_][A-Za-z0-9_]*)/);
        if (env) {
          return { errors: [{ text: `LUX 🔒 : ${rel} lit process.env.${env[1]} dans le navigateur. Seules les variables qui commencent par LUX_PUBLIC_ y sont disponibles (les autres restent secrètes côté serveur).` }] };
        }
        return undefined;
      });
    },
  };
}

/** Variables publiques LUX_PUBLIC_* injectées dans le JS du navigateur (comme NEXT_PUBLIC_*). */
export function publicEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (k.startsWith("LUX_PUBLIC_") && v !== undefined) out[`process.env.${k}`] = JSON.stringify(v);
  }
  return out;
}
