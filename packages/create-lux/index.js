#!/usr/bin/env node
// create-lux : crée un projet LUX prêt à l'emploi (comme create-next-app).
//   npm create @toufatech/lux@latest mon-site
//   pnpm create @toufatech/lux mon-site · yarn create @toufatech/lux mon-site · bun create @toufatech/lux mon-site
// Options : --template vide|vitrine|boutique  --ts|--js  --pm npm|pnpm|yarn|bun
//           --no-install  --no-git  --yes (aucune question)
// Aucune dépendance : seulement Node.js.

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const PKG = JSON.parse(readFileSync(join(ICI, "package.json"), "utf8"));
const NODE_MIN = 22;
const NODE_CONSEILLE = 26;
const MODELES = {
  vide: "Vide — une page et un composant, pour partir de zéro",
  vitrine: "Vitrine — accueil, services, contact protégé, mentions légales",
  boutique: "Boutique — catalogue, panier, commande, paiement Stripe",
};
const GESTIONNAIRES = ["npm", "pnpm", "yarn", "bun"];

// Couleurs (désactivées si la sortie n'est pas un terminal ou si NO_COLOR est défini).
const couleur = stdout.isTTY && !process.env.NO_COLOR;
const c = (code) => (s) => (couleur ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const gras = c(1), vert = c(32), rouge = c(31), gris = c(90), violet = c(35);

function stop(message) {
  console.error(`\n  ${rouge("✗")} ${message}\n`);
  process.exit(1);
}

// ---------- 1. Node.js assez récent ? ----------
const major = Number(process.versions.node.split(".")[0]);
if (major < NODE_MIN) {
  const aide = process.platform === "win32" ? "winget install OpenJS.NodeJS.LTS"
    : process.platform === "darwin" ? `brew install node@${NODE_CONSEILLE}`
    : `curl -fsSL https://fnm.vercel.app/install | bash && fnm install ${NODE_CONSEILLE}`;
  stop(`LUX demande Node.js ${NODE_MIN} ou plus récent (tu as ${process.versions.node}).\n    → ${aide}  (ou https://nodejs.org)`);
}

// ---------- 2. Options ----------
const args = process.argv.slice(2);
const opt = (nom) => {
  const i = args.indexOf(nom);
  return i >= 0 ? args[i + 1] : undefined;
};
const a = (nom) => args.includes(nom);
if (a("--help") || a("-h")) {
  console.log(`
  ${gras("create-lux")} ${PKG.version} — crée un projet LUX

  npm create @toufatech/lux@latest [dossier] [options]

  --template vide|vitrine|boutique   modèle de départ (défaut : vide)
  --ts | --js                        TypeScript (défaut) ou JavaScript
  --pm npm|pnpm|yarn|bun             gestionnaire de paquets (défaut : celui qui lance la commande)
  --no-install                       ne pas installer les dépendances
  --no-git                           ne pas créer de dépôt Git
  --yes, -y                          aucune question, valeurs par défaut
`);
  process.exit(0);
}
const VALEURS = new Set(["--template", "--pm"]);
let dossier = args.find((x, i) => !x.startsWith("-") && !VALEURS.has(args[i - 1] ?? ""));
let modele = opt("--template");
let langage = a("--js") ? "js" : a("--ts") ? "ts" : undefined;
const auto = a("--yes") || a("-y") || !stdin.isTTY;

// Gestionnaire : celui qui a lancé la commande (npm_config_user_agent = "pnpm/10.0.0 npm/? node/…").
const agent = (process.env.npm_config_user_agent ?? "").split("/")[0];
const pm = opt("--pm") ?? (GESTIONNAIRES.includes(agent) ? agent : "npm");
if (!GESTIONNAIRES.includes(pm)) stop(`Gestionnaire inconnu « ${pm} » (npm, pnpm, yarn, bun)`);
if (modele && !MODELES[modele]) stop(`Modèle inconnu « ${modele} » (${Object.keys(MODELES).join(", ")})`);

console.log(`\n  ${violet(gras("LUX"))} ${gris("— nouveau projet")}\n`);

// ---------- 3. Questions (si besoin) ----------
if (!auto && (!dossier || !modele || !langage)) {
  const rl = createInterface({ input: stdin, output: stdout });
  const question = async (q, defaut) => (await rl.question(`  ${q} ${gris(`(${defaut})`)} `)).trim() || defaut;
  try {
    if (!dossier) dossier = await question("Nom du projet ?", "mon-site");
    if (!modele) {
      const noms = Object.keys(MODELES);
      noms.forEach((n, i) => console.log(`    ${i + 1}. ${MODELES[n]}`));
      const r = await question("Modèle ? 1, 2 ou 3", "1");
      modele = noms[Number(r) - 1] ?? (MODELES[r] ? r : "vide");
    }
    if (!langage) langage = (await question("TypeScript ? o/n", "o")).toLowerCase().startsWith("n") ? "js" : "ts";
  } finally {
    rl.close();
  }
}
dossier ??= "mon-site";
modele ??= "vide";
langage ??= "ts";

// ---------- 4. Dossier cible ----------
const cible = resolve(dossier);
const nomDossier = basename(cible);
// Nom de paquet npm valide : minuscules, chiffres, tirets.
const nom = nomDossier.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9._-]+/g, "-").replace(/^[._-]+|[-]+$/g, "") || "mon-site";
// Titre affiché sur le site : « mon-site » → « Mon site » (caractères spéciaux retirés).
const titre = (nomDossier.replace(/[-_.]+/g, " ").replace(/[^\p{L}\p{N} '’]/gu, "").trim() || "Mon site").replace(/^./, (x) => x.toUpperCase());

if (existsSync(cible)) {
  if (!statSync(cible).isDirectory()) stop(`« ${dossier} » existe déjà et n'est pas un dossier.`);
  const contenu = readdirSync(cible).filter((n) => ![".git", ".DS_Store", "Thumbs.db"].includes(n));
  if (contenu.length) stop(`Le dossier « ${dossier} » n'est pas vide. Choisis un autre nom ou vide-le.`);
}

// ---------- 5. Copie du modèle ----------
const source = join(ICI, "templates", modele, langage);
if (!existsSync(source)) stop(`Modèle introuvable : ${modele}/${langage}`);
cpSync(source, cible, { recursive: true });
// npm retire les fichiers « . » des paquets publiés : ils sont stockés sans le point.
for (const [de, vers] of [["gitignore", ".gitignore"], ["dockerignore", ".dockerignore"], ["env.example", ".env.example"]]) {
  if (existsSync(join(cible, de))) renameSync(join(cible, de), join(cible, vers));
}

// Commandes selon le gestionnaire de paquets.
const RUN = { npm: "npm run", pnpm: "pnpm", yarn: "yarn", bun: "bun run" }[pm];
const X = { npm: "npx", pnpm: "pnpm exec", yarn: "yarn", bun: "bunx" }[pm];
const DOCKER = {
  npm: {
    deps: "COPY package.json package-lock.json* ./\nRUN if [ -f package-lock.json ]; then npm ci; else npm install; fi",
    build: "npm run build",
    prune: "npm prune --omit=dev",
  },
  pnpm: {
    deps: "RUN npm install -g pnpm\nCOPY package.json pnpm-lock.yaml* pnpm-workspace.yaml* ./\nRUN pnpm install --frozen-lockfile",
    build: "pnpm run build",
    prune: "pnpm prune --prod",
  },
  yarn: {
    deps: "RUN command -v yarn || npm install -g yarn\nCOPY package.json yarn.lock* ./\nRUN yarn install --frozen-lockfile",
    build: "yarn build",
    prune: "yarn install --production --frozen-lockfile",
  },
  bun: {
    deps: "RUN npm install -g bun\nCOPY package.json bun.lock* ./\nRUN bun install --frozen-lockfile",
    build: "bun run build",
    prune: "rm -rf node_modules && bun install --production --frozen-lockfile",
  },
}[pm];

// Version de LUX : celle publiée avec ce create-lux (ou un paquet local pour les tests : LUX_PACKAGE=/chemin/lux.tgz).
const versionLux = process.env.LUX_PACKAGE ? `file:${resolve(process.env.LUX_PACKAGE)}` : PKG.luxVersion;
const devDeps = langage === "ts" ? PKG.typescriptDeps : {};
const VARIABLES = {
  nom,
  titre,
  lux_version: versionLux,
  dev_deps: JSON.stringify(devDeps, null, 4).replace(/\n}/, "\n  }"),
  pm_run: RUN,
  pm_x: X,
  docker_deps: DOCKER.deps,
  docker_build: DOCKER.build,
  docker_prune: DOCKER.prune,
};
const TEXTE = /\.(tsx?|jsx?|css|json|md|ya?ml|example)$|^(Dockerfile|\.gitignore|\.dockerignore)$/;
(function remplacer(dir) {
  for (const n of readdirSync(dir)) {
    const f = join(dir, n);
    if (statSync(f).isDirectory()) remplacer(f);
    else if (TEXTE.test(n)) {
      const s = readFileSync(f, "utf8");
      const t = s.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in VARIABLES ? VARIABLES[k] : m));
      if (t !== s) writeFileSync(f, t);
    }
  }
})(cible);

// pnpm 10+ bloque les scripts d'installation : on autorise seulement ceux de LUX (esbuild, sharp).
if (pm === "pnpm") {
  writeFileSync(join(cible, "pnpm-workspace.yaml"), "# Paquets autorisés à lancer un script d'installation\nonlyBuiltDependencies:\n  - esbuild\n  - sharp\nallowBuilds:\n  esbuild: true\n  sharp: true\n");
}

// .env de développement avec un secret aléatoire (jamais versionné : il est dans .gitignore).
const exemple = readFileSync(join(cible, ".env.example"), "utf8");
writeFileSync(join(cible, ".env"), exemple.replace(/^LUX_SECRET=.*$/m, `LUX_SECRET=${randomBytes(32).toString("hex")}`), { mode: 0o600 });

console.log(`  ${vert("✓")} Projet créé : ${gras(relative(process.cwd(), cible) || ".")} ${gris(`(${modele}, ${langage === "ts" ? "TypeScript" : "JavaScript"}, ${pm})`)}`);

// ---------- 6. Installation des dépendances ----------
const lancer = (cmd, cmdArgs, opts = {}) =>
  spawnSync(cmd, cmdArgs, { cwd: cible, stdio: "inherit", shell: process.platform === "win32", ...opts });

let installe = false;
if (!a("--no-install")) {
  console.log(`  ${gris(`→ ${pm} install…`)}\n`);
  const r = lancer(pm, ["install"]);
  installe = r.status === 0;
  if (!installe) console.log(`\n  ${rouge("✗")} Installation échouée. Relance ${gras(`${pm} install`)} dans le dossier.`);
  else console.log(`\n  ${vert("✓")} Dépendances installées`);
}

// ---------- 7. Dépôt Git ----------
if (!a("--no-git") && !existsSync(join(cible, ".git"))) {
  const dansDepot = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { cwd: cible, stdio: "ignore" }).status === 0;
  const git = spawnSync("git", ["--version"], { stdio: "ignore" }).status === 0;
  if (git && !dansDepot && lancer("git", ["init", "-q", "-b", "main"], { stdio: "ignore" }).status === 0) {
    lancer("git", ["add", "-A"], { stdio: "ignore" });
    const commit = lancer("git", ["commit", "-q", "-m", "Projet créé avec create-lux"], { stdio: "ignore" });
    console.log(`  ${vert("✓")} Dépôt Git créé${commit.status === 0 ? " (premier commit)" : ""}`);
  }
}

// ---------- 8. Suite ----------
const cd = relative(process.cwd(), cible);
console.log(`
  ${gras("C'est prêt !")}

    ${cd ? `cd ${cd.includes(" ") ? `"${cd}"` : cd}\n    ` : ""}${installe ? "" : `${pm} install\n    `}${RUN} dev        ${gris("→ http://localhost:3000")}

  ${gris(`Vérifier l'installation : ${X} lux doctor`)}
  ${gris("Docker : docker compose up --build")}
`);
