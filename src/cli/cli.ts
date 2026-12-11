// Ligne de commande LUX.
//   lux dev   [dossier]  → développement : compile, sert, recharge à chaque sauvegarde
//   lux build [dossier]  → compilation de production dans .lux/
//   lux start [dossier]  → sert la version compilée
//   lux check [dossier]  → contrôle de sécurité du code
//   lux audit [dossier]  → contrôle du code + failles connues des dépendances npm
//   lux doctor [dossier] → vérifie l'installation (Node, dépendances, réglages, sécurité)
// Options : --port 3000. Réglages : lux.config.ts et fichiers .env du projet.

import { spawnSync } from "node:child_process";
import { watch } from "node:fs";
import { join, resolve } from "node:path";
import { corailForme } from "../build/css.js";
import { build } from "../build/build.js";
import { loadConfig, loadEnvFiles, loadUserConfig } from "../config/load.js";
import { buildTarget, TARGETS, type Target } from "../build/targets.js";
import type { ResolvedConfig } from "../config/config.js";
import { checkProject, printFindings } from "../security/check.js";
import { createLuxServer } from "../server/server.js";
import { doctor, NODE_MIN, aideNode } from "./doctor.js";
import { existsSync, readFileSync, realpathSync } from "node:fs";

// Version de LUX (lue dans son package.json).
const VERSION: string = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;

// Node trop ancien : message clair plutôt qu'une erreur obscure plus loin.
if (Number(process.versions.node.split(".")[0]) < NODE_MIN) {
  console.error(`\n  ✗ LUX demande Node.js ${NODE_MIN} ou plus récent (tu as ${process.versions.node}).\n    → ${aideNode()}\n`);
  process.exit(1);
}

process.setSourceMapsEnabled(true);

const args = process.argv.slice(2);

// lux create mon-site : crée un projet (même outil que « npm create @toufatech/lux »).
// Marche aussi sans npm : npx github:TOUFATECH/lux create mon-site
if (args[0] === "create") {
  const { spawnSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const createur = fileURLToPath(new URL("../../packages/create-lux/index.js", import.meta.url));
  if (!existsSync(createur)) {
    console.error("\n  ✗ Outil de création introuvable dans cette installation de LUX.\n    → npm create @toufatech/lux@latest mon-site\n");
    process.exit(1);
  }
  const r = spawnSync(process.execPath, [createur, ...args.slice(1)], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}

const command = args[0];
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const VALUED = new Set(["--port", "--target"]);
const dirArg = args.slice(1).find((a, i, all) => !a.startsWith("--") && !VALUED.has(all[i - 1] ?? ""));
const root = existsSync(resolve(dirArg ?? ".")) ? realpathSync(resolve(dirArg ?? ".")) : resolve(dirArg ?? "."); // chemin réel (macOS)

const HELP = `
  LUX ${VERSION} — framework web de TOUFATECH

  lux create [nom] [--js]             crée un nouveau projet
  lux dev   [dossier] [--port 3000]   développement (recompile et recharge)
  lux build [dossier] [--target node|cloudflare|vercel|static]
                                      compilation de production (+ fichiers de déploiement)
  lux start [dossier] [--port 3000]   sert la version compilée
  lux check [dossier]                 contrôle de sécurité du code
  lux audit [dossier]                 code + failles connues des dépendances
  lux doctor [dossier]                vérifie Node, dépendances, réglages et sécurité
  lux --version

  Réglages : lux.config.ts (projet) et .env (secrets). Voir docs/reglages.md
`;

async function timed(label: string, fn: () => Promise<unknown>) {
  const t = performance.now();
  await fn();
  console.log(`  ✓ ${label} en ${Math.round(performance.now() - t)} ms`);
}

function listen(lux: ReturnType<typeof createLuxServer>, cfg: ResolvedConfig, dev: boolean) {
  const port = Number(flag("--port") ?? cfg.server.port);
  const host = cfg.server.host ?? (dev ? "localhost" : "0.0.0.0");
  if (dev && host !== "localhost" && host !== "127.0.0.1") {
    console.warn(`  ⚠️  Mode dev exposé sur ${host} : les erreurs détaillées sont visibles par le réseau. Utilise HOST=localhost.`);
  }
  lux.server.listen(port, host, () => {
    console.log(`\n  LUX prêt sur http://${host === "0.0.0.0" ? "localhost" : host}:${port}\n`);
  });
}

async function dev() {
  console.log("\n  LUX — mode développement");
  let cfg = await loadConfig(root, "development");
  await timed("Compilé", () => build({ root, dev: true, config: cfg }));
  const lux = createLuxServer({ root, dev: true, config: cfg });
  listen(lux, cfg, true);

  // Recompile à chaque modification (court délai pour regrouper les sauvegardes).
  let timer: NodeJS.Timeout | undefined;
  let running = Promise.resolve();
  watch(root, { recursive: true }, (_event, file) => {
    if (!file || /(^|[\\/])(\.lux[^\\/]*|node_modules|\.git)([\\/]|$)/.test(file) || file.endsWith(".corail.d.ts")) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      running = running.then(async () => {
        try {
          if (/^lux\.config\.|^\.env/.test(file)) {
            cfg = await loadConfig(root, "development");
            console.log("  ↻ Réglages rechargés (redémarre lux dev pour les réglages du serveur)");
          }
          const avant = file.endsWith(".corail") ? corailForme(join(root, file)) : undefined;
          await timed(`Recompilé (${file})`, () => build({ root, dev: true, config: cfg }));
          // Style seul modifié : remplacé dans la page sans la recharger (on garde ce qui est tapé, ouvert…).
          // Pour un .corail, pareil tant que ses composants et variantes restent les mêmes.
          const styleSeul = /\.(css|scss|sass|less)$/.test(file) || (avant !== undefined && avant === corailForme(join(root, file)));
          lux.reload(styleSeul ? "css" : "full");
        } catch (e) {
          const message = (e as Error).message;
          console.error("  ✗ Erreur :\n", message);
          lux.setBuildError(message);
        }
      });
    }, 80);
  });
}

async function main() {
  switch (command) {
    case "dev":
      return dev();
    case "build": {
      const target = (flag("--target") ?? "node") as Target;
      if (!TARGETS.includes(target)) throw new Error(`Cible inconnue « ${target} » (node, cloudflare, vercel, static)`);
      console.log(`\n  LUX — compilation de production (cible : ${target})`);
      const cfg = await loadConfig(root, "production");
      await timed("Compilé", () => build({ root, config: cfg }));
      const summary = await buildTarget(root, target, cfg, await loadUserConfig(root));
      console.log(`  ✓ ${summary}`);
      return;
    }
    case "start": {
      const cfg = await loadConfig(root, "production");
      return listen(createLuxServer({ root, config: cfg }), cfg, false);
    }
    case "check": {
      loadEnvFiles(root, "development");
      console.log("\n  LUX Check — sécurité du code");
      process.exit(printFindings(checkProject(root)) > 0 ? 1 : 0);
    }
    case "audit": {
      console.log("\n  LUX Audit — code et dépendances");
      const errors = printFindings(checkProject(root));
      console.log("\n  Dépendances (npm audit, failles hautes et critiques) :");
      const r = spawnSync("npm", ["audit", "--omit=dev", "--audit-level=high"], { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
      process.exit(errors > 0 || r.status !== 0 ? 1 : 0);
    }
    case "doctor":
      process.exit(await doctor(root, VERSION));
    case "--version":
    case "-v":
    case "version":
      console.log(VERSION);
      return;
    case undefined:
    case "help":
    case "--help":
      console.log(HELP);
      return;
    default:
      console.log(`  Commande inconnue : ${command}\n${HELP}`);
      process.exit(1);
  }
}

main().catch((e) => {
  console.error("  ✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
