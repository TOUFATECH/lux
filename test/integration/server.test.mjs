// Serveur complet sur l'appli de démo : pages, API, actions, cache, SEO, sécurité.
import { test } from "node:test";
import assert from "node:assert/strict";
import { jsx } from "../../dist/core/jsx-runtime.js";
import { project, serve } from "../helpers.mjs";

test("serveur : pages, API, 404, redirection, sécurité", async (t) => {
  // Copie de la démo dans un dossier temporaire pour ne pas toucher au dépôt.
  const { base } = await serve(t, project(t));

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
  const { renderToString: rts } = await import("../../dist/render/render.js");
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
