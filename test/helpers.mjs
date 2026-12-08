// Outils partagés par les tests.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../dist/build/build.js";
import { resolveConfig } from "../dist/config/config.js";
import { createLuxServer } from "../dist/server/server.js";

/** Appli de démonstration utilisée comme base de test. */
export const DEMO = join(import.meta.dirname, "fixtures/demo");
export const BOUTIQUE = join(import.meta.dirname, "fixtures/boutique");
export const CLI = join(import.meta.dirname, "../bin/lux.js");

/** Contexte de rendu minimal. */
export const ctx = (nonce) => ({ islands: new Set(), nonce });

/** Copie la démo dans un dossier temporaire (supprimé à la fin) et applique des fichiers.
 *  `inside: true` : dossier créé dans le dépôt (test/.tmp), pour trouver ses node_modules (sass, less…). */
export function project(t, files = {}, from = DEMO, { inside = false } = {}) {
  const parent = inside ? join(import.meta.dirname, ".tmp") : tmpdir();
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(join(parent, "lux-test-"));
  cpSync(from, dir, { recursive: true, filter: (p) => !/[\\/]\.lux/.test(p) });
  for (const [f, content] of Object.entries(files)) {
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), content);
  }
  // Nettoyage tolérant : sous Windows, un fichier encore ouvert ne doit pas faire échouer le test.
  t.after(() => {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (e) {
      console.warn(`Dossier de test non supprimé (${e.code}) : ${dir}`);
    }
  });
  return dir;
}

/** Compile et démarre un serveur de production sur un port libre. Renvoie l'adresse de base. */
export async function serve(t, dir, userConfig = {}) {
  const config = resolveConfig(userConfig);
  await build({ root: dir, config });
  const lux = createLuxServer({ root: dir, config });
  await new Promise((ok) => lux.server.listen(0, ok));
  // Ferme aussi les connexions gardées ouvertes (keep-alive), sinon le test ne se termine jamais.
  t.after(() => {
    lux.server.closeAllConnections();
    lux.server.close();
  });
  const port = lux.server.address().port;
  return { base: `http://localhost:${port}`, port };
}

/** Requête HTTP brute (pour forger des en-têtes que fetch interdit, comme Host). */
export function raw(port, request) {
  return new Promise((ok) => {
    let data = "";
    const s = connect(port, "127.0.0.1", () => s.write(request));
    s.on("data", (d) => (data += d));
    s.on("end", () => ok(data));
    s.on("error", () => ok(data));
    setTimeout(() => s.destroy(), 1500);
  });
}
