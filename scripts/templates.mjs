// Prépare les modèles de projet de create-lux, en TypeScript ET en JavaScript.
//   templates/commun   → fichiers communs (package.json, Dockerfile, .env.example…)
//   templates/vide, templates/vitrine, examples/boutique (+ templates/boutique) → pages
// La version JavaScript est tirée de la version TypeScript : les types sont effacés
// (ts-blank-space), les commentaires et la mise en page sont gardés.
// Sortie : packages/create-lux/templates/<modèle>/<ts|js>/

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "packages", "create-lux", "templates");

// ts-blank-space et SA version de TypeScript (la 7 n'a plus d'API JavaScript).
const req = createRequire(join(ROOT, "package.json"));
const tsbsPath = req.resolve("ts-blank-space");
const ts = createRequire(tsbsPath)("typescript");
const { blankSourceFile } = await import(tsbsPath);

const MODELES = {
  vide: [join(ROOT, "templates", "vide")],
  vitrine: [join(ROOT, "templates", "vitrine")],
  boutique: [join(ROOT, "examples", "boutique"), join(ROOT, "templates", "boutique")],
};
// Jamais copiés depuis les exemples (compilation, cache, secrets, réglages propres au dépôt).
const EXCLUS = new Set([".lux", ".lux-next", ".lux-old", ".lux-cache", "node_modules", ".env", ".gitignore", ".env.example", "README.md", "tsconfig.json"]);

function liste(dir, base = dir) {
  return readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? liste(f, base) : [relative(base, f)];
  });
}

/** Efface les types d'un fichier TS/TSX et nettoie les blancs laissés à leur place. */
function versJs(code, file) {
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.ESNext, false, kind);
  let erreur = null;
  const js = blankSourceFile(sf, (n) => { erreur ??= n.getText(sf); });
  if (erreur) throw new Error(`${file} : syntaxe TypeScript non effaçable (${erreur.slice(0, 60)}…)`);
  // ts-blank-space garde le même nombre de lignes : on compare ligne à ligne avec l'original.
  const avant = code.split("\n");
  return js
    .split("\n")
    .flatMap((l, i) => {
      const t = l.replace(/\s+$/, "");
      // Ligne entièrement faite de types (import type, interface, type X = …) → supprimée.
      if (avant[i].trim() !== "" && (t.trim() === "" || t.trim() === ";")) return [];
      return [t.replace(/(\w) {2,}\(/g, "$1(").replace(/(\S) {2,}(?=\S)/g, "$1 ").replace(/(\S) +([),;])/g, "$1$2").replace(/, \}/g, " }")];
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

/** Renomme les mentions de fichiers TypeScript dans les textes (README, commentaires). */
const mentionsJs = (s) => s.replace(/\.tsx\b/g, ".jsx").replace(/\.server\.ts\b/g, ".server.js").replace(/lux\.config\.ts\b/g, "lux.config.js").replace(/(\w)\.ts\b/g, "$1.js");

const TEXTE = /\.(tsx?|jsx?|css|json|md|ya?ml|txt|svg|example)$|^(Dockerfile|gitignore|dockerignore|env\.example)$/;

rmSync(OUT, { recursive: true, force: true });
for (const [nom, sources] of Object.entries(MODELES)) {
  const ts_ = join(OUT, nom, "ts");
  mkdirSync(ts_, { recursive: true });
  cpSync(join(ROOT, "templates", "commun"), ts_, { recursive: true });
  for (const src of sources) {
    cpSync(src, ts_, { recursive: true, filter: (f) => !EXCLUS.has(f.split(/[\\/]/).pop()) || f === src });
  }

  // Version JavaScript
  const js_ = join(OUT, nom, "js");
  for (const rel of liste(ts_)) {
    const from = join(ts_, rel);
    if (rel === "lux-env.d.ts" || rel === "tsconfig.json") continue;
    let to = join(js_, rel);
    mkdirSync(dirname(to), { recursive: true });
    if (/\.tsx?$/.test(rel) && !rel.endsWith(".d.ts")) {
      to = to.replace(/\.tsx$/, ".jsx").replace(/\.ts$/, ".js");
      writeFileSync(to, mentionsJs(versJs(readFileSync(from, "utf8"), rel)));
    } else if (TEXTE.test(rel.split(/[\\/]/).pop())) {
      writeFileSync(to, mentionsJs(readFileSync(from, "utf8")));
    } else {
      cpSync(from, to);
    }
  }
  // Éditeur : JSX de LUX reconnu dans les fichiers .js/.jsx
  writeFileSync(join(js_, "jsconfig.json"), JSON.stringify({
    compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", jsxImportSource: "@toufatech/lux", checkJs: false },
    include: ["app", "components", "lib", "lux.config.js"],
  }, null, 2) + "\n");
  console.log(`  ✓ ${nom} : ${liste(ts_).length} fichiers (ts), ${liste(js_).length} (js)`);
}
if (!existsSync(join(OUT, "vide", "js", "app", "page.jsx"))) throw new Error("modèle JS incomplet");
