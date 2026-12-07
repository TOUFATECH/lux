// Attaques contre le serveur : Host, liens symboliques, nonce, bannissement.
import { test } from "node:test";
import assert from "node:assert/strict";
import { symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { build } from "../../dist/build/build.js";
import { CLI, project, raw, serve } from "../helpers.mjs";

test("Injection d'en-tête Host : refusée ; site.allowedHosts respecté", async (t) => {
  const { port } = await serve(t, project(t));
  const forged = await raw(port, 'GET /robots.txt HTTP/1.1\r\nHost: pirate.example"><script>\r\nConnection: close\r\n\r\n');
  assert.match(forged, /^HTTP\/1\.1 400/);
  assert.doesNotMatch(forged, /pirate/);
  // Liste blanche de domaines (réglage site.allowedHosts)
  const { port: p2 } = await serve(t, project(t), { site: { allowedHosts: ["toufatech.com"] } });
  const other = await raw(p2, "GET / HTTP/1.1\r\nHost: pirate.example\r\nConnection: close\r\n\r\n");
  assert.match(other, /^HTTP\/1\.1 421/);
  const good = await raw(p2, "GET / HTTP/1.1\r\nHost: toufatech.com\r\nConnection: close\r\n\r\n");
  assert.match(good, /^HTTP\/1\.1 200/);
});

test("Lien symbolique dans public/ vers l'extérieur : non servi", async (t) => {
  const dir = project(t);
  writeFileSync(join(tmpdir(), "lux-secret.txt"), "SECRET");
  symlinkSync(join(tmpdir(), "lux-secret.txt"), join(dir, "public", "fuite.txt"));
  const { base } = await serve(t, dir);
  const r = await fetch(`${base}/fuite.txt`);
  assert.notEqual(await r.text(), "SECRET");
});

test("Cache de page : nouveau nonce CSP à chaque réponse", async (t) => {
  const { base } = await serve(t, project(t));
  const nonce = async () => (await fetch(`${base}/a-propos`)).headers.get("content-security-policy").match(/nonce-([^']+)/)[1];
  const a = await nonce();
  const b = await nonce(); // servie depuis le cache
  assert.notEqual(a, b);
});

test("Robots démasqués par formulaire → IP bannie automatiquement", async (t) => {
  // Serveur dans un processus séparé : le bannissement ne pollue pas les autres tests.
  const dir = project(t);
  await build({ root: dir });
  const port = 30000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [CLI, "start", dir, "--port", String(port)], {
    env: { ...process.env, LUX_SECRET: "x".repeat(32) },
    stdio: "ignore",
  });
  t.after(() => child.kill());
  await new Promise((r) => setTimeout(r, 800));
  const base = `http://localhost:${port}`;
  const page = await (await fetch(base + "/a-propos")).text();
  const token = page.match(/name="lux_t" value="([^"]+)"/)[1];
  // 5 envois avec le champ piège rempli
  for (let i = 0; i < 4; i++) {
    await fetch(base + "/a-propos", { method: "POST", headers: { origin: base }, body: new URLSearchParams({ email: "a@b.fr", lux_t: token, lux_website: "spam" }) });
  }
  // Les sondes de failles comptent aussi
  await fetch(base + "/wp-login.php");
  assert.equal((await fetch(base + "/")).status, 403, "IP bannie après 5 comportements de robot");
});
