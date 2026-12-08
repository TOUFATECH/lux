// Parcours d'achat complet sur test/fixtures/boutique (build de production) :
// vitrine → fiche → panier (cookie du développeur) → livraison → paiement → confirmation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { BOUTIQUE, project, serve } from "../helpers.mjs";

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Mini-navigateur : garde le cookie, envoie les formulaires avec leurs champs LUX. */
function client(base) {
  let cookie = "";
  const req = async (path, init = {}) => {
    const r = await fetch(base + path, { redirect: "manual", ...init, headers: { cookie, origin: base, ...(init.headers ?? {}) } });
    const set = r.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return r;
  };
  return {
    get cookie() { return cookie; },
    get: (path) => req(path),
    html: async (path) => (await req(path)).text(),
    /** Jeton anti-bot du premier formulaire POST de la page. */
    token: (html) => html.match(/name="lux_t" value="([^"]+)"/)[1],
    post: (path, fields) => req(path, { method: "POST", body: new URLSearchParams(fields) }),
  };
}

test("boutique : achat complet en mode démo, sans JavaScript", async (t) => {
  delete process.env.STRIPE_SECRET_KEY;
  const { base } = await serve(t, project(t, {}, BOUTIQUE));
  const c = client(base);

  // Vitrine : produits, images optimisées, filtre de catégorie, lien actif
  const accueil = await c.html("/");
  assert.match(accueil, /<picture><source type="image\/avif"/);
  const tel = await c.html("/produits?categorie=telephones");
  assert.match(tel, /iPhone 16 128 Go/);
  assert.doesNotMatch(tel, /Kit Starlink/, "filtre : pas de produits Internet");
  assert.match(tel, /<a href="\/produits" aria-current="page">Produits<\/a>/);

  // Fiche produit + ajout au panier (formulaire serveur) → cookie posé par le code de la boutique
  const fiche = await c.html("/produits/iphone-16");
  const tokenFiche = c.token(fiche);
  await pause(1600); // délai humain exigé par LUX Shield
  const ajout = await c.post("/produits/iphone-16", { quantite: "2", lux_t: tokenFiche });
  assert.equal(ajout.status, 303);
  assert.equal(ajout.headers.get("location"), "/panier");
  assert.match(c.cookie, /^panier=[a-f0-9]{32}$/);
  assert.match(ajout.headers.get("set-cookie"), /HttpOnly; SameSite=Lax/);

  // Quantité au-delà du stock (5) → plafonnée
  await c.post("/produits/iphone-16", { quantite: "50", lux_t: tokenFiche });
  const panier = await c.html("/panier");
  assert.match(panier, /value="5"/, "quantité plafonnée au stock");
  assert.match(panier, /data-testid="total">5\s?495,00\s?€/, "total recalculé côté serveur : 5 × 1 099 €, livraison offerte");
  // Icône du panier (îlot) : l'API donne le nombre
  assert.deepEqual(await (await c.get("/api/panier")).json(), { nombre: 5 });

  // Modifier la quantité
  await c.post("/panier", { produit: "iphone-16", quantite: "1", lux_t: c.token(panier) });
  assert.deepEqual(await (await c.get("/api/panier")).json(), { nombre: 1 });

  // Livraison : erreur de validation, puis adresse valide
  const liv = await c.html("/commande/livraison");
  const tokenLiv = c.token(liv);
  await pause(1600);
  const bad = await (await c.post("/commande/livraison", { nom: "Ali", email: "pas-un-mail", telephone: "0639123456", adresse: "1 rue X", commune: "Mamoudzou", lux_t: tokenLiv })).text();
  assert.match(bad, /Adresse e-mail invalide/);
  assert.match(bad, /value="Ali"/, "les champs déjà remplis sont conservés");
  const ok = await c.post("/commande/livraison", { nom: "Ali Saïd", email: "ali@exemple.yt", telephone: "0639 12 34 56", adresse: "12 rue du Marché", commune: "Mamoudzou", lux_t: tokenLiv });
  assert.equal(ok.headers.get("location"), "/commande/paiement");

  // Paiement (démo) → confirmation
  const pay = await c.html("/commande/paiement");
  assert.match(pay, /Mode démo/);
  assert.match(pay, /aria-current="step">3\. Paiement/);
  await pause(1600);
  const paid = await c.post("/commande/paiement", { lux_t: c.token(pay) });
  const loc = paid.headers.get("location");
  assert.match(loc, /^\/commande\/confirmation\?id=CMD-[0-9A-F]{10}$/);
  const conf = await c.html(loc);
  assert.match(conf, /Commande <strong>CMD-[0-9A-F]+<\/strong> payée : 1\s?099,00\s?€/, "1 099 €, livraison offerte dès 100 €");
  assert.deepEqual(await (await c.get("/api/panier")).json(), { nombre: 0 }, "panier vidé après paiement");

  // Un autre visiteur ne peut pas voir la commande
  assert.match(await (await fetch(base + loc)).text(), /Commande introuvable/);
});

test("boutique : cache vitrine oui, panier jamais ; pas de fuite entre clients", async (t) => {
  const { base } = await serve(t, project(t, {}, BOUTIQUE));
  await fetch(base + "/produits/starlink-mini");
  assert.equal((await fetch(base + "/produits/starlink-mini")).headers.get("x-lux-cache"), "HIT");
  const a = await fetch(base + "/panier", { headers: { cookie: "panier=" + "a".repeat(32) } });
  assert.equal(a.headers.get("x-lux-cache"), null, "le panier n'est pas mis en cache");
  assert.equal((await fetch(base + "/api/panier")).headers.get("cache-control"), "private, no-store");
});

test("boutique : webhook Stripe — signature vérifiée, rejeu refusé", async (t) => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_" + "x".repeat(24);
  t.after(() => delete process.env.STRIPE_WEBHOOK_SECRET);
  const { base } = await serve(t, project(t, {}, BOUTIQUE));
  const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: { payment_status: "paid", client_reference_id: "CMD-INCONNUE" } } });
  const sign = (ts, body, secret = process.env.STRIPE_WEBHOOK_SECRET) =>
    `t=${ts},v1=${createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex")}`;
  const send = (sig, body = payload) =>
    fetch(base + "/api/webhooks/stripe", { method: "POST", body, headers: { "stripe-signature": sig, "user-agent": "Stripe/1.0" } });
  const now = Math.floor(Date.now() / 1000);
  assert.equal((await send(sign(now, payload))).status, 200, "signature valide");
  assert.equal((await send(sign(now, payload, "whsec_faux"))).status, 400, "mauvais secret");
  assert.equal((await send(sign(now - 3600, payload))).status, 400, "rejeu d'un vieux message");
  assert.equal((await send(sign(now, payload), payload.replace("paid", "unpaid"))).status, 400, "contenu modifié");
  assert.equal((await send("")).status, 400, "sans signature");
});
