// Cibles de déploiement : Cloudflare Workers et Vercel (Build Output API v3).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { BOUTIQUE, CLI, project } from "../helpers.mjs";

function buildFor(t, target) {
  const dir = project(t, {}, BOUTIQUE);
  writeFileSync(join(dir, "package.json"), '{ "name": "@toufatech/toufashop", "private": true, "type": "module" }\n');
  const r = spawnSync(process.execPath, [CLI, "build", dir, "--target", target], { encoding: "utf8", env: { ...process.env, NODE_PATH: "" } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return { dir, log: r.stdout };
}

test("Cloudflare : Worker autonome + fichiers statiques + wrangler.jsonc", async (t) => {
  const { dir, log } = buildFor(t, "cloudflare");
  assert.match(log, /Cloudflare : Worker prêt/);
  const cf = join(dir, ".lux/cloudflare");
  assert.ok(existsSync(join(cf, "worker.js")));
  assert.ok(existsSync(join(cf, "assets/favicon.svg")), "public/ copié");
  assert.ok(existsSync(join(cf, "assets/_headers")));
  assert.match(readFileSync(join(cf, "assets/_headers"), "utf8"), /\/_lux\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
  const wrangler = readFileSync(join(dir, "wrangler.jsonc"), "utf8");
  assert.match(wrangler, /"name": "toufashop"/);
  assert.match(wrangler, /"nodejs_compat"/);

  // Le Worker répond à une Request standard (comme sur Cloudflare).
  const worker = (await import(pathToFileURL(join(cf, "worker.js")).href)).default;
  const get = (path, init = {}) =>
    worker.fetch(new Request("https://boutique.toufatech.com" + path, { ...init, headers: { host: "boutique.toufatech.com", "cf-connecting-ip": "198.51.100.4", ...(init.headers ?? {}) } }));
  const home = await get("/");
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-security-policy"), /nonce-/);
  assert.equal(home.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains", "HTTPS → HSTS");
  const html = await home.text();
  assert.match(html, /<img alt="iPhone 16 128 Go"[^>]*src="\/images\/produits\/iphone-16\.jpg"/, "sans optimiseur : image d'origine");
  assert.equal((await get("/produits/inexistant")).status, 404);
  assert.deepEqual(await (await get("/api/panier")).json(), { nombre: 0 });
  assert.equal((await get("/", { headers: { host: "pirate.example" } })).status, 421);
});

test("Vercel : Build Output API v3, routage et fonction Node", async (t) => {
  const { dir, log } = buildFor(t, "vercel");
  assert.match(log, /Vercel : \.vercel\/output prêt/);
  const out = join(dir, ".vercel/output");
  const vc = JSON.parse(readFileSync(join(out, "functions/index.func/.vc-config.json"), "utf8"));
  assert.equal(vc.launcherType, "Nodejs");
  assert.match(vc.runtime, /^nodejs\d+\.x$/);
  const config = JSON.parse(readFileSync(join(out, "config.json"), "utf8"));
  assert.equal(config.version, 3);
  assert.deepEqual(config.routes.map((r) => r.handle ?? r.dest ?? "headers"), ["headers", "headers", "headers", "filesystem", "/index?__lux_path=/$1"]);
  assert.deepEqual(config.images.sizes, [240, 320, 480, 640, 800, 1024, 1280]);
  assert.ok(existsSync(join(out, "static/favicon.svg")));
  assert.ok(!readFileSync(join(out, "functions/index.func/index.mjs"), "utf8").includes("from \"sharp\""), "sharp non embarqué");

  // Simulateur Vercel : la boutique répond à travers la fonction.
  const port = 37000 + Math.floor(Math.random() * 1000);
  const sim = spawn(process.execPath, [join(import.meta.dirname, "../platforms/vercel-sim.mjs"), dir, String(port)], { stdio: "ignore" });
  t.after(() => sim.kill());
  await new Promise((r) => setTimeout(r, 1200));
  const base = `http://localhost:${port}`;
  const cat = await (await fetch(base + "/produits?categorie=internet")).text();
  assert.match(cat, /<h1>Internet<\/h1>/, "chemin et paramètres d'URL conservés");
  assert.match(cat, /srcset="\/_vercel\/image\?url=%2Fimages%2Fproduits%2F/, "optimiseur d'images Vercel");
  assert.equal((await fetch(base + "/page-inexistante")).status, 404);
  assert.equal((await fetch(base + "/favicon.svg")).headers.get("content-type"), "image/svg+xml");
});

test("Site statique : pages fixes + generateStaticParams, 404, sitemap, avertissements", async (t) => {
  const dir = project(t);
  const r = spawnSync(process.execPath, [CLI, "build", dir, "--target", "static"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const out = join(dir, ".lux/static");
  for (const f of ["index.html", "a-propos/index.html", "blog/bonjour/index.html", "blog/signaux/index.html", "404.html", "sitemap.xml", "robots.txt"]) {
    assert.ok(existsSync(join(out, f)), f);
  }
  assert.match(readFileSync(join(out, "blog/bonjour/index.html"), "utf8"), /<h1>Bonjour LUX<\/h1>/);
  assert.match(readFileSync(join(out, "404.html"), "utf8"), /404/);
  assert.ok(existsSync(join(out, "_lux")), "fichiers compilés copiés");
  assert.match(r.stderr + r.stdout, /route API \/api\/contact ignorée/);
  assert.match(r.stderr + r.stdout, /\/a-propos : son formulaire \(action\) ne marchera pas sans serveur/);
});
