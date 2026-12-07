// Tests automatiques de LUX (lancer avec : npm test)
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { signal, computed, effect, batch } from "../dist/signals.js";
import { renderToString, island } from "../dist/render.js";
import { jsx, Fragment } from "../dist/jsx-runtime.js";
import { matchRoute, scanApp } from "../dist/router.js";
import { build } from "../dist/build.js";
import { createLuxServer } from "../dist/server.js";

const ctx = () => ({ islands: new Set() });

test("signaux : effet, computed, batch", () => {
  const a = signal(1);
  const double = computed(() => a.value * 2);
  let runs = 0;
  effect(() => { a.value; runs++; });
  a.value = 5;
  assert.equal(double.value, 10);
  batch(() => { a.value = 6; a.value = 7; });
  assert.equal(runs, 3); // initial + 5 + une seule fois pour le batch
});

test("rendu : échappement XSS du texte et des attributs", async () => {
  const html = await renderToString(
    jsx("a", { href: '"><script>alert(1)</script>', title: "x'y", children: "<b>salut</b>" }),
    ctx(),
  );
  assert.equal(html, '<a href="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;" title="x&#39;y">&lt;b&gt;salut&lt;/b&gt;</a>');
});

test("rendu : événements ignorés côté serveur, nom de balise forgé refusé", async () => {
  assert.equal(await renderToString(jsx("button", { onClick: () => 1, disabled: true }), ctx()), "<button disabled></button>");
  await assert.rejects(renderToString(jsx("img src=x onerror=alert(1)", {}), ctx()));
});

test("rendu : composants async, fragments, signaux, style", async () => {
  const s = signal("ok");
  const Async = async ({ n }) => jsx("i", { children: n });
  const html = await renderToString(
    jsx(Fragment, { children: [jsx(Async, { n: 2 }), s, jsx("p", { style: { fontSize: 12, marginTop: 0 } })] }),
    ctx(),
  );
  assert.equal(html, '<i>2</i>ok<p style="font-size:12px;margin-top:0"></p>');
});

test("rendu : îlot avec props sérialisées", async () => {
  const c = ctx();
  const Comp = island("demo", ({ n }) => jsx("b", { children: n }));
  const html = await renderToString(jsx(Comp, { n: 4, fn: () => 1 }), c);
  assert.match(html, /<lux-island data-src="\/_lux\/islands\/demo\.js" data-load="visible" data-props="\{&quot;n&quot;:4\}"/);
  assert.ok(c.islands.has("demo"));
  // lux-load="none" : HTML seul, aucun JavaScript chargé
  const c2 = ctx();
  assert.equal(await renderToString(jsx(Comp, { n: 1, "lux-load": "none" }), c2), "<b>1</b>");
  assert.equal(c2.islands.size, 0);
  await assert.rejects(renderToString(jsx(Comp, { "lux-load": "bizarre" }), ctx()));
});

test("routeur : priorité fixe > dynamique > attrape-tout, groupes ignorés", () => {
  const { routes } = scanApp(join(import.meta.dirname, "../example/app"));
  assert.equal(matchRoute(routes, "/blog/bonjour").params.slug, "bonjour");
  assert.deepEqual(matchRoute(routes, "/docs/a/b").params.path, ["a", "b"]);
  assert.equal(matchRoute(routes, "/a-propos").route.path, "/a-propos");
  assert.equal(matchRoute(routes, "/docs"), null);
  assert.equal(matchRoute(routes, "/%E0%A4%A"), null);
});

test("serveur : pages, API, 404, redirection, sécurité", async (t) => {
  // Copie de l'exemple dans un dossier temporaire pour ne pas toucher au dépôt.
  const dir = mkdtempSync(join(tmpdir(), "lux-"));
  cpSync(join(import.meta.dirname, "../example"), dir, { recursive: true, filter: (p) => !p.includes(".lux") });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  await build({ root: dir });
  const lux = createLuxServer({ root: dir });
  await new Promise((ok) => lux.server.listen(0, ok));
  t.after(() => lux.server.close());
  const base = `http://localhost:${lux.server.address().port}`;

  const home = await fetch(base + "/");
  const html = await home.text();
  assert.equal(home.status, 200);
  assert.equal(home.headers.get("x-content-type-options"), "nosniff");
  assert.match(html, /<title>Accueil \| LUX<\/title>/);
  assert.match(html, /\/_lux\/boot-[A-Z0-9]+\.js/);

  const apropos = await (await fetch(base + "/a-propos")).text();
  assert.doesNotMatch(apropos, /boot\.js/); // pas d'îlot → pas de JS

  assert.equal((await fetch(base + "/blog/inconnu")).status, 404);
  const redir = await fetch(base + "/docs/ancien", { redirect: "manual" });
  assert.equal(redir.status, 308);
  assert.equal(redir.headers.get("location"), "/docs/nouveau");

  const post = await fetch(base + "/api/contact", { method: "POST", body: JSON.stringify({ nom: "Ali" }) });
  assert.deepEqual(await post.json(), { message: "Merci Ali, message bien reçu !" });
  assert.equal((await fetch(base + "/api/contact", { method: "DELETE" })).status, 405);
  assert.equal((await fetch(base + "/", { method: "POST" })).status, 405);
  assert.equal((await fetch(base + "/_lux/%2e%2e/manifest.json")).status, 404);
  assert.equal((await fetch(base + "/%2e%2e%2fpackage.json")).status, 404);

  // --- Innovations LUX ---
  // Chargement des îlots
  assert.match(html, /data-src="\/_lux\/islands\/components_Counter-[A-Z0-9]+\.js" data-load="eager"/);
  assert.match(html, /data-src="\/_lux\/islands\/components_ContactForm-[A-Z0-9]+\.js" data-load="idle"/);
  // Fichiers compilés : cache d'un an
  const bootUrl = html.match(/src="(\/_lux\/boot-[A-Z0-9]+\.js)"/)[1];
  assert.match((await fetch(base + bootUrl)).headers.get("cache-control"), /immutable/);
  // Rendu parallèle des composants async frères
  const { renderToString: rts } = await import("../dist/render.js");
  const lent = async () => { await new Promise((r) => setTimeout(r, 100)); return "x"; };
  const t0 = Date.now();
  await rts([jsx(lent, {}), jsx(lent, {}), jsx(lent, {})], { islands: new Set() });
  assert.ok(Date.now() - t0 < 200, "les 3 blocs de 100 ms doivent tourner en parallèle");

  // sitemap.xml et robots.txt automatiques (avec les articles de generateStaticParams, sans la 404)
  const sitemap = await (await fetch(base + "/sitemap.xml")).text();
  for (const u of ["/", "/a-propos", "/blog/bonjour", "/blog/signaux"]) assert.ok(sitemap.includes(`<loc>${base}${u}</loc>`), u);
  assert.doesNotMatch(sitemap, /docs|api/);
  assert.match(await (await fetch(base + "/robots.txt")).text(), /Sitemap: .*\/sitemap\.xml/);

  // Action de formulaire protégée par LUX Shield
  const page = await (await fetch(base + "/a-propos")).text();
  assert.match(page, /name="lux_website"/); // honeypot injecté automatiquement
  const token = page.match(/name="lux_t" value="([^"]+)"/)[1];
  const send = (fields, headers = { origin: base }) =>
    fetch(base + "/a-propos", { method: "POST", body: new URLSearchParams(fields), headers });
  // Sans origine → CSRF refusé
  assert.equal((await send({ email: "a@b.fr", lux_t: token }, {})).status, 403);
  // Sans jeton → refusé
  assert.equal((await send({ email: "a@b.fr" })).status, 403);
  // Envoi trop rapide (< 1,5 s) → robot : la page s'affiche sans exécuter l'action
  assert.doesNotMatch(await (await send({ email: "a@b.fr", lux_t: token })).text(), /inscrit/);
  await new Promise((r) => setTimeout(r, 1600));
  // Honeypot rempli → robot
  assert.doesNotMatch(await (await send({ email: "a@b.fr", lux_t: token, lux_website: "spam.com" })).text(), /inscrit/);
  // Humain : ça passe
  assert.match(await (await send({ email: "a@b.fr", lux_t: token })).text(), /Merci, a@b\.fr est inscrit/);
  // Limite de 4 envois/minute atteinte (les essais précédents comptent aussi)
  const blocked = await send({ email: "e@f.fr", lux_t: token });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);

  // Cache de page : MISS puis HIT
  assert.equal((await fetch(base + "/a-propos?x=1")).headers.get("x-lux-cache"), "MISS");
  assert.equal((await fetch(base + "/a-propos?x=1")).headers.get("x-lux-cache"), "HIT");
  assert.equal((await fetch(base + "/")).headers.get("x-lux-cache"), null);

  // CSP avec nonce, compression, ETag
  const r = await fetch(base + "/", { headers: { "accept-encoding": "br" } });
  const csp = r.headers.get("content-security-policy");
  const body = await r.text(); // fetch décompresse tout seul
  const nonce = csp.match(/'nonce-([^']+)'/)[1];
  assert.ok(body.includes(`nonce="${nonce}"`));
  assert.match(csp, /object-src 'none'/);
  assert.equal(r.headers.get("content-encoding"), "br");
  const etag = r.headers.get("etag");
  assert.ok(etag);

  // API : appel depuis un autre site refusé (CSRF), sauf GET
  const evil = await fetch(base + "/api/contact", { method: "POST", body: "{}", headers: { origin: "https://pirate.example" } });
  assert.equal(evil.status, 403);
  assert.equal((await fetch(base + "/api/contact", { headers: { origin: "https://pirate.example" } })).status, 200);
  // Limite de la route API dépassée → 429 en JSON lisible par le formulaire
  let last;
  for (let i = 0; i < 6; i++) last = await fetch(base + "/api/contact", { method: "POST", body: JSON.stringify({ nom: "x" }) });
  assert.equal(last.status, 429);
  assert.match((await last.json()).erreur, /Trop de requêtes, réessaie dans \d+ s/);

  // Scanners refusés, URL trop longue refusée
  assert.equal((await fetch(base + "/", { headers: { "user-agent": "sqlmap/1.7" } })).status, 403);
  assert.equal((await fetch(base + "/?" + "a".repeat(9000))).status, 414);
  assert.equal((await fetch(base + "/", { method: "PROPFIND" })).status, 405);
});

test("sécurité : liens javascript: neutralisés, redirection ouverte bloquée", async () => {
  const { safeUrl } = await import("../dist/url.js");
  for (const bad of ["javascript:alert(1)", " JaVa\tScRiPt:alert(1)", "vbscript:x", "data:text/html,<script>"]) {
    assert.match(safeUrl(bad), /^about:blank/, bad);
  }
  assert.equal(safeUrl("/blog"), "/blog");
  assert.equal(safeUrl("https://toufatech.com"), "https://toufatech.com");
  const html = await renderToString(jsx("a", { href: "javascript:alert(1)", children: "x" }), ctx());
  assert.doesNotMatch(html, /javascript/);
  const { isLocalUrl } = await import("../dist/navigation.js");
  assert.ok(isLocalUrl("/merci"));
  assert.ok(!isLocalUrl("//pirate.example"));
  assert.ok(!isLocalUrl("https://pirate.example"));
  assert.ok(!isLocalUrl("/\\pirate.example"));
});

test("build atomique : une erreur garde l'ancienne version", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lux-"));
  cpSync(join(import.meta.dirname, "../example"), dir, { recursive: true, filter: (p) => !p.includes(".lux") });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const first = await build({ root: dir });
  writeFileSync(join(dir, "app/page.tsx"), "export default function () { return <p>oups</ }");
  await assert.rejects(build({ root: dir }));
  const kept = JSON.parse(readFileSync(join(dir, ".lux/manifest.json"), "utf8"));
  assert.equal(kept.buildId, first.buildId);
  assert.ok(!existsSync(join(dir, ".lux-next")));
});
