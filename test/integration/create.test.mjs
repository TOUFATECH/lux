// create-lux : le projet de départ, en TypeScript et en JavaScript, doit compiler et répondre.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { serve } from "../helpers.mjs";

const ROOT = join(import.meta.dirname, "../..");
const CREATE = join(ROOT, "packages/create-lux/index.js");

// Modèles générés une fois (TS → JS).
const gen = spawnSync(process.execPath, [join(ROOT, "scripts/templates.mjs")], { encoding: "utf8" });
assert.equal(gen.status, 0, gen.stderr);

function fichiers(dir, base = dir) {
  return readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? fichiers(f, base) : [f.slice(base.length + 1)];
  });
}

function creer(t, ...options) {
  const parent = mkdtempSync(join(tmpdir(), "lux-create-"));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [CREATE, "Mon Projet", "--yes", "--no-install", "--no-git", ...options], { cwd: parent, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return join(parent, "Mon Projet");
}

for (const langage of ["ts", "js"]) {
  {
    test(`create-lux en ${langage} : fichiers, secrets, compilation, réponse`, async (t) => {
      const dir = creer(t, `--${langage}`);
      const liste = fichiers(dir);

      // Fichiers « point » restaurés, aucun espace réservé oublié
      for (const f of [".gitignore", ".dockerignore", ".env.example", ".env", "Dockerfile", "compose.yaml", "README.md"]) assert.ok(liste.includes(f), f);
      for (const f of liste.filter((f) => !f.endsWith(".svg"))) {
        assert.doesNotMatch(readFileSync(join(dir, f), "utf8"), /\{\{\w+\}\}/, `espace réservé restant dans ${f}`);
      }
      const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
      assert.equal(pkg.name, "mon-projet");
      assert.match(pkg.dependencies["@toufatech/lux"], /^(\^\d|github:TOUFATECH\/lux)/);

      // Secret de développement unique, .env jamais versionné
      assert.match(readFileSync(join(dir, ".env"), "utf8"), /^LUX_SECRET=[a-f0-9]{64}$/m);
      assert.match(readFileSync(join(dir, ".gitignore"), "utf8"), /^\.env$/m);
      assert.match(readFileSync(join(dir, ".dockerignore"), "utf8"), /^\.env$/m);

      // Langage choisi respecté
      const ts = liste.filter((f) => /\.tsx?$/.test(f));
      if (langage === "js") {
        assert.deepEqual(ts, [], "aucun fichier TypeScript en JavaScript");
        assert.ok(existsSync(join(dir, "jsconfig.json")));
        assert.equal(pkg.devDependencies.typescript, undefined);
      } else {
        assert.ok(ts.length > 0);
        assert.ok(pkg.devDependencies.typescript);
      }

      // Compile et répond
      const { base } = await serve(t, dir);
      const r = await fetch(base + "/");
      assert.equal(r.status, 200);
      const html = await r.text();
      assert.match(html, /Mon Projet/);
      assert.match(html, /<img src="\/lux\.svg" alt="Logo LUX"/);
      assert.match(html, /Bienvenue sur LUX/);
      assert.equal((await fetch(base + "/lux.svg")).status, 200);
      // Projet propre : aucun contenu de démonstration
      assert.doesNotMatch(html, /panier|compteur|boutique/i);
      for (const d of ["components", "lib", "public"]) assert.ok(existsSync(join(dir, d)), d);
      assert.equal(await (await fetch(base + "/_lux/health")).text(), "ok");
    });
  }
}

test("create-lux : dossier non vide refusé", (t) => {
  const dir = creer(t);
  const parent = join(dir, "..");
  const r = spawnSync(process.execPath, [CREATE, "Mon Projet", "--yes", "--no-install"], { cwd: parent, encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /n'est pas vide/);
});

test("create-lux : Dockerfile adapté au gestionnaire de paquets", (t) => {
  const npm = readFileSync(join(creer(t, "--pm", "npm"), "Dockerfile"), "utf8");
  assert.match(npm, /npm ci/);
  assert.match(npm, /USER lux/);
  assert.match(npm, /HEALTHCHECK/);
  const pnpm = creer(t, "--pm", "pnpm");
  assert.match(readFileSync(join(pnpm, "Dockerfile"), "utf8"), /pnpm install --frozen-lockfile/);
  assert.ok(existsSync(join(pnpm, "pnpm-workspace.yaml")));
  assert.match(readFileSync(join(creer(t, "--pm", "bun"), "README.md"), "utf8"), /bun run dev/);
});
