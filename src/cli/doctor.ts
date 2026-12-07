// lux doctor : vérifie que la machine et le projet sont prêts (Node, dépendances, réglages, sécurité).
// Code de sortie 1 s'il reste un problème bloquant (✗), 0 sinon (les ⚠️ sont des conseils).

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { arch, platform } from "node:os";
import { join } from "node:path";
import { loadEnvFiles, loadUserConfig } from "../config/load.js";
import { resolveConfig } from "../config/config.js";

/** Version minimale de Node.js et version conseillée (LTS la plus récente). */
export const NODE_MIN = 22;
export const NODE_CONSEILLE = 26;

type Niveau = "ok" | "info" | "alerte" | "erreur";
interface Ligne { niveau: Niveau; texte: string; aide?: string }

const ICONES: Record<Niveau, string> = { ok: "✓", info: "•", alerte: "⚠️ ", erreur: "✗" };
const OS: Record<string, string> = { win32: "Windows", darwin: "macOS", linux: "Linux" };

/** Aide pour installer ou mettre à jour Node.js selon le système. */
export function aideNode(os = platform()): string {
  if (os === "win32") return `winget install OpenJS.NodeJS.LTS   (ou https://nodejs.org)`;
  if (os === "darwin") return `brew install node@${NODE_CONSEILLE}   (ou https://nodejs.org)`;
  return `curl -fsSL https://fnm.vercel.app/install | bash && fnm install ${NODE_CONSEILLE}   (ou https://nodejs.org)`;
}

/** Port libre ? (vrai si on peut l'ouvrir puis le refermer). */
function portLibre(port: number, host: string): Promise<boolean> {
  return new Promise((ok) => {
    const s = createServer();
    s.once("error", () => ok(false));
    s.listen(port, host, () => s.close(() => ok(true)));
  });
}

/** Gestionnaire de paquets du projet, d'après son fichier de verrouillage. */
function gestionnaire(root: string): string | null {
  if (existsSync(join(root, "pnpm-lock.yaml"))) return "pnpm";
  if (existsSync(join(root, "yarn.lock"))) return "yarn";
  if (existsSync(join(root, "bun.lock")) || existsSync(join(root, "bun.lockb"))) return "bun";
  if (existsSync(join(root, "package-lock.json"))) return "npm";
  return null;
}

function contientPage(dir: string): boolean {
  if (!existsSync(dir)) return false;
  return readdirSync(dir, { withFileTypes: true }).some((e) =>
    e.isDirectory() ? contientPage(join(dir, e.name)) : /^page\.(tsx|ts|jsx|js)$/.test(e.name));
}

export async function doctor(root: string, version: string): Promise<number> {
  const l: Ligne[] = [];
  const add = (niveau: Niveau, texte: string, aide?: string) => l.push({ niveau, texte, aide });

  // 1. Machine
  const major = Number(process.versions.node.split(".")[0]);
  if (major < NODE_MIN) add("erreur", `Node.js ${process.versions.node} : trop ancien (minimum ${NODE_MIN})`, aideNode());
  else if (major < NODE_CONSEILLE) add("ok", `Node.js ${process.versions.node} (conseillé : ${NODE_CONSEILLE} LTS)`);
  else add("ok", `Node.js ${process.versions.node}`);
  add("info", `${OS[platform()] ?? platform()} ${arch()} — LUX ${version}`);

  // 2. Dépendances de LUX
  const req = createRequire(join(root, "package.json"));
  try {
    const esbuild = req("esbuild") as { version: string };
    add("ok", `esbuild ${esbuild.version} (compilation)`);
  } catch {
    try {
      const esbuild = createRequire(import.meta.url)("esbuild") as { version: string };
      add("ok", `esbuild ${esbuild.version} (compilation)`);
    } catch {
      add("erreur", "esbuild introuvable : les dépendances ne sont pas installées", "npm install");
    }
  }
  try {
    createRequire(import.meta.url)("sharp");
    add("ok", "sharp présent (images AVIF/WebP optimisées sur serveur Node)");
  } catch {
    add("info", "sharp absent : images servies d'origine sur Node (facultatif : npm install sharp)");
  }

  // 3. Projet
  const pkgFile = join(root, "package.json");
  if (!existsSync(pkgFile)) {
    add("erreur", "Pas de package.json ici : lance lux doctor dans le dossier du projet", "npm create @toufatech/lux@latest mon-site");
  } else {
    const pm = gestionnaire(root);
    add(pm ? "ok" : "alerte", pm ? `Gestionnaire de paquets : ${pm}` : "Aucun fichier de verrouillage (package-lock.json…)", pm ? undefined : "npm install (versions figées = installations identiques partout)");
    if (!existsSync(join(root, "node_modules"))) add("erreur", "Dépendances non installées (node_modules absent)", "npm install");
  }
  if (!contientPage(join(root, "app"))) add("erreur", "Aucune page trouvée dans app/", "Crée app/page.tsx (ou page.jsx)");
  else add("ok", "Pages trouvées dans app/");

  // 4. Réglages
  loadEnvFiles(root, "development");
  try {
    const cfg = resolveConfig(await loadUserConfig(root));
    add("ok", "lux.config valide");
    const secret = process.env.LUX_SECRET ?? "";
    if (!secret) add("alerte", "LUX_SECRET absent : obligatoire en production (formulaires signés)", "node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"  → à mettre dans .env");
    else if (secret.length < 32) add("erreur", "LUX_SECRET trop court (32 caractères minimum)");
    else add("ok", "LUX_SECRET défini");
    if (!cfg.site.allowedHosts?.length) add("alerte", "site.allowedHosts vide : conseillé en production (bloque les faux en-têtes Host)");
    if (!cfg.site.url) add("info", "site.url non défini : sitemap.xml utilisera l'adresse de la requête");
    const host = cfg.server.host ?? "localhost";
    if (!(await portLibre(cfg.server.port, host === "0.0.0.0" ? "0.0.0.0" : "127.0.0.1"))) {
      add("alerte", `Port ${cfg.server.port} déjà utilisé`, `lux dev --port ${cfg.server.port + 1}`);
    } else add("ok", `Port ${cfg.server.port} libre`);
  } catch (e) {
    add("erreur", `lux.config invalide : ${(e as Error).message}`);
  }

  // 5. Sécurité du dépôt
  const gi = join(root, ".gitignore");
  const ignore = existsSync(gi) ? readFileSync(gi, "utf8") : "";
  if (!/^\.env/m.test(ignore)) add("erreur", ".env n'est pas dans .gitignore : tes secrets partiraient sur GitHub", "Ajoute la ligne .env dans .gitignore");
  else add("ok", ".env ignoré par Git");

  // Affichage
  console.log("\n  LUX Doctor\n");
  for (const x of l) {
    console.log(`  ${ICONES[x.niveau]} ${x.texte}`);
    if (x.aide) console.log(`      → ${x.aide}`);
  }
  const erreurs = l.filter((x) => x.niveau === "erreur").length;
  const alertes = l.filter((x) => x.niveau === "alerte").length;
  console.log(erreurs ? `\n  ${erreurs} problème(s) à corriger.\n` : `\n  Tout est prêt${alertes ? ` (${alertes} conseil(s))` : ""}.\n`);
  return erreurs ? 1 : 0;
}
