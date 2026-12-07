// Chargement des réglages d'un projet : fichiers .env puis lux.config.ts.

import * as esbuild from "esbuild";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { resolveConfig, type LuxConfig, type ResolvedConfig } from "./config.js";
import { luxResolver } from "../build/plugins.js";

const CONFIG_FILES = ["lux.config.ts", "lux.config.js", "lux.config.mjs"];

/** Charge .env, .env.<mode>, .env.local (le plus précis gagne ; les vraies variables d'environnement gagnent toujours). */
export function loadEnvFiles(root: string, mode: "development" | "production") {
  // Ordre de lecture : du plus précis au plus général, car loadEnvFile n'écrase jamais une variable déjà définie.
  for (const name of [`.env.${mode}.local`, ".env.local", `.env.${mode}`, ".env"]) {
    const file = join(root, name);
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

/** Lit lux.config.ts (compilé à la volée) et renvoie les réglages complets. */
export async function loadConfig(root: string, mode: "development" | "production"): Promise<ResolvedConfig> {
  loadEnvFiles(root, mode);
  return resolveConfig(await loadUserConfig(root));
}

/** Contenu brut de lux.config.ts (sans les valeurs par défaut ni l'environnement). */
export async function loadUserConfig(root: string): Promise<LuxConfig> {
  const file = CONFIG_FILES.map((f) => join(root, f)).find(existsSync);
  if (!file) return {};

  const dir = mkdtempSync(join(tmpdir(), "lux-config-"));
  try {
    const out = join(dir, "config.mjs");
    await esbuild.build({
      entryPoints: [file],
      outfile: out,
      bundle: true,
      format: "esm",
      platform: "node",
      packages: "external",
      logLevel: "silent",
      plugins: [luxResolver("server")],
    });
    const mod = await import(pathToFileURL(out).href);
    const user: LuxConfig = mod.default ?? {};
    resolveConfig(user); // vérifie les valeurs tout de suite (message clair en cas d'erreur)
    return user;
  } catch (e) {
    throw new Error(`LUX : impossible de lire ${file} — ${(e as Error).message}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
