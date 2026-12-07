// Ligne de commande : lux dev | lux build | lux start
//   lux dev   [dossier] [--port 3000]  → compile, sert et recharge à chaque modification
//   lux build [dossier]                → compile pour la production dans .lux/
//   lux start [dossier] [--port 3000]  → sert la version compilée
//   lux check [dossier]                → contrôle de sécurité du code
//   lux audit [dossier]                → contrôle du code + failles connues des dépendances npm

import { watch } from "node:fs";
import { resolve } from "node:path";
import { build } from "./build.js";
import { checkProject, printFindings } from "./check.js";
import { spawnSync } from "node:child_process";
import { createLuxServer } from "./server.js";

process.setSourceMapsEnabled(true);

const args = process.argv.slice(2);
const command = args[0];
const portIndex = args.indexOf("--port");
const port = Number(portIndex >= 0 ? args[portIndex + 1] : process.env.PORT ?? 3000);
const dirArg = args.slice(1).find((a, i, all) => !a.startsWith("--") && all[i - 1] !== "--port");
const root = resolve(dirArg ?? ".");
const host = process.env.HOST ?? (command === "dev" ? "localhost" : "0.0.0.0");

async function timed(label: string, fn: () => Promise<unknown>) {
  const t = performance.now();
  await fn();
  console.log(`  ✓ ${label} en ${Math.round(performance.now() - t)} ms`);
}

function listen(lux: ReturnType<typeof createLuxServer>) {
  lux.server.listen(port, host, () => {
    console.log(`\n  LUX prêt sur http://${host === "0.0.0.0" ? "localhost" : host}:${port}\n`);
  });
}

async function main() {
  switch (command) {
    case "build": {
      console.log("\n  LUX — compilation de production");
      await timed("Compilé", () => build({ root }));
      break;
    }
    case "start": {
      listen(createLuxServer({ root }));
      break;
    }
    case "dev": {
      console.log("\n  LUX — mode développement");
      await timed("Compilé", () => build({ root, dev: true }));
      if (host !== "localhost" && host !== "127.0.0.1") {
        console.warn(`  ⚠️  Mode dev exposé sur ${host} : les erreurs détaillées sont visibles par le réseau. Utilise HOST=localhost.`);
      }
      const lux = createLuxServer({ root, dev: true });
      listen(lux);

      // Recompile à chaque modification (avec un court délai pour regrouper les sauvegardes).
      let timer: NodeJS.Timeout | undefined;
      let running = Promise.resolve();
      watch(root, { recursive: true }, (_event, file) => {
        if (!file || /(^|[\\/])(\.lux[^\\/]*|node_modules|\.git)([\\/]|$)/.test(file)) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          running = running.then(async () => {
            try {
              await timed(`Recompilé (${file})`, () => build({ root, dev: true }));
              lux.reload();
            } catch (e) {
              console.error("  ✗ Erreur de compilation :\n", (e as Error).message);
            }
          });
        }, 80);
      });
      break;
    }
    case "check": {
      // Contrôle de sécurité du code, sans compiler.
      console.log("\n  LUX Check — sécurité du code");
      const errors = printFindings(checkProject(root));
      process.exit(errors > 0 ? 1 : 0);
    }
    case "audit": {
      // Code + dépendances npm (failles connues).
      console.log("\n  LUX Audit — code et dépendances");
      const errors = printFindings(checkProject(root));
      console.log("\n  Dépendances (npm audit, failles hautes et critiques) :");
      const r = spawnSync("npm", ["audit", "--omit=dev", "--audit-level=high"], { cwd: root, stdio: "inherit" });
      process.exit(errors > 0 || r.status !== 0 ? 1 : 0);
    }
    default:
      console.log("Utilisation : lux <dev|build|start|check|audit> [dossier] [--port 3000]");
      process.exit(command ? 1 : 0);
  }
}

main().catch((e) => {
  console.error("  ✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
