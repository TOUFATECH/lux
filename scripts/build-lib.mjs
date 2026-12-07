// Compile le code source de LUX (src/*.ts) en JavaScript dans dist/.
// Fichier par fichier, sans regrouper : le build des applis réutilise ces fichiers.

import * as esbuild from "esbuild";
import { readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (name.endsWith(".ts")) files.push(full);
  }
};
walk("src");

rmSync("dist", { recursive: true, force: true });
await esbuild.build({
  entryPoints: files,
  outdir: "dist",
  outbase: "src",
  format: "esm",
  platform: "neutral",
  target: "es2022",
  logLevel: "info",
});
