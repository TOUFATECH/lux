// Réglages : valeurs par défaut, lux.config.ts, fichiers .env, variables d'environnement, validation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { resolveConfig } from "../../dist/config/config.js";
import { loadConfig } from "../../dist/config/load.js";
import { project } from "../helpers.mjs";

/** Exécute fn avec des variables d'environnement temporaires. */
function withEnv(vars, fn) {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
}

test("réglages : valeurs par défaut sûres", () => {
  const c = resolveConfig();
  assert.equal(c.site.lang, "fr");
  assert.equal(c.security.shield, true);
  assert.deepEqual(c.security.rateLimit, { max: 600, window: 60 });
  assert.equal(c.performance.prefetch, "prerender");
  assert.ok(c.security.secret.length >= 32, "secret aléatoire si LUX_SECRET absent");
  assert.equal(c.security.secretFromEnv, false);
});

test("réglages : lux.config surchargé par les variables d'environnement", () => {
  const user = { site: { url: "https://a.fr", allowedHosts: ["a.fr"] }, performance: { prefetch: "prefetch" } };
  assert.equal(resolveConfig(user).site.url, "https://a.fr");
  withEnv({ LUX_SITE_URL: "https://b.fr/", LUX_ALLOWED_HOSTS: "b.fr, WWW.b.fr", LUX_PREFETCH: "off", LUX_SHIELD: "off" }, () => {
    const c = resolveConfig(user);
    assert.equal(c.site.url, "https://b.fr");
    assert.deepEqual(c.site.allowedHosts, ["b.fr", "www.b.fr"]);
    assert.equal(c.performance.prefetch, "off");
    assert.equal(c.security.shield, false);
  });
});

test("réglages : valeurs incohérentes refusées avec un message clair", () => {
  assert.throws(() => resolveConfig({ site: { url: "toufatech.com" } }), /site\.url/);
  assert.throws(() => resolveConfig({ server: { port: 70000 } }), /port/);
  assert.throws(() => resolveConfig({ performance: { prefetch: "vite" } }), /prefetch/);
  assert.throws(() => resolveConfig({ security: { rateLimit: { max: 0, window: 60 } } }), /rateLimit/);
  withEnv({ LUX_SECRET: "trop-court" }, () => assert.throws(() => resolveConfig(), /32 caractères/));
});

test("réglages : lux.config.ts et .env du projet chargés", async (t) => {
  const dir = project(t, {
    ".env": "LUX_SECRET=" + "s".repeat(40) + "\nLUX_PUBLIC_NOM=Démo\n",
    ".env.local": "LUX_PUBLIC_NOM=Local\n", // le plus précis gagne
  });
  const keys = ["LUX_SECRET", "LUX_PUBLIC_NOM"];
  t.after(() => keys.forEach((k) => delete process.env[k]));
  const c = await loadConfig(dir, "production");
  assert.equal(c.site.url, "https://demo.toufatech.com"); // depuis lux.config.ts de la démo
  assert.ok(c.site.allowedHosts.includes("demo.toufatech.com"));
  assert.equal(c.security.secretFromEnv, true); // depuis .env
  assert.equal(process.env.LUX_PUBLIC_NOM, "Local");

  writeFileSync(join(dir, "lux.config.ts"), "export default { site: { url: 'pas-une-url' } };");
  await assert.rejects(loadConfig(dir, "production"), /site\.url/);
});
