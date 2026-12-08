// Fonctions ajoutées en 0.5 : cookies, connexion, fichiers, cache par étiquettes,
// middleware, pages d'erreur, redirections, vidéo (Range), GIF, Sass/LESS, For/Show/model.
import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CookieJar, parseCookies } from "../../dist/tools/cookies.js";
import { endSession, getSession, hashPassword, needsRehash, requireSession, safeReturnTo, startSession, verifyPassword } from "../../dist/tools/auth.js";
import { detectType, download, parseSize, readUpload, safeFileName } from "../../dist/tools/files.js";
import { parseRange } from "../../dist/server/static.js";
import { renderToString } from "../../dist/render/render.js";
import { createVNode } from "../../dist/core/shared.js";
import { For, Show } from "../../dist/core/control.js";
import { Video, Audio, Pdf } from "../../dist/render/media.js";
import { signal } from "../../dist/core/signals.js";
import { getRedirect } from "../../dist/router/navigation.js";
import { project, serve, ctx } from "../helpers.mjs";

const VIDE = join(import.meta.dirname, "../fixtures/vide");
const h = createVNode;
const html = (node) => renderToString(node, ctx("n"));
process.env.LUX_SECRET ??= "x".repeat(40);

// ---------------------------------------------------------------- Cookies

test("cookies : réglages sûrs par défaut, signés, chiffrés, falsification détectée", () => {
  const req = new Request("http://localhost/", { headers: { cookie: 'a=1; b="deux%20mots"; a=ignore' } });
  assert.deepEqual({ ...parseCookies(req.headers.get("cookie")) }, { a: "1", b: "deux mots" });
  const jar = new CookieJar(req);
  jar.set("theme", "sombre", { maxAge: 60 });
  const [c] = jar.headers();
  assert.match(c, /^theme=sombre; Path=\/; Max-Age=60; HttpOnly; SameSite=Lax$/); // pas Secure en http://
  const https = new CookieJar(new Request("https://site.yt/"));
  https.set("t", "1");
  assert.match(https.headers()[0], /; Secure; HttpOnly; SameSite=Lax/);
  assert.throws(() => jar.set("__Host-x", "1"), /HTTPS/);
  assert.throws(() => jar.set("bad name", "1"), /nom invalide/);

  jar.setSigned("panier", "42");
  const signed = jar.headers().find((x) => x.startsWith("panier="));
  const value = decodeURIComponent(signed.split(";")[0].slice("panier=".length));
  assert.equal(new CookieJar(new Request("http://localhost/", { headers: { cookie: `panier=${encodeURIComponent(value)}` } })).getSigned("panier"), "42");
  const forged = value.replace(/^42/, "999");
  assert.equal(new CookieJar(new Request("http://localhost/", { headers: { cookie: `panier=${encodeURIComponent(forged)}` } })).getSigned("panier"), undefined);

  jar.setEncrypted("secret", "données privées");
  const enc = decodeURIComponent(jar.headers().find((x) => x.startsWith("secret=")).split(";")[0].slice(7));
  assert.ok(!enc.includes("privées"));
  const back = new CookieJar(new Request("http://localhost/", { headers: { cookie: `secret=${encodeURIComponent(enc)}` } }));
  assert.equal(back.getEncrypted("secret"), "données privées");
  const tampered = enc.slice(0, -2) + (enc.endsWith("A") ? "BB" : "AA");
  assert.equal(new CookieJar(new Request("http://localhost/", { headers: { cookie: `secret=${tampered}` } })).getEncrypted("secret"), undefined);
});

// ---------------------------------------------------------------- Connexion

test("auth : mots de passe scrypt, sessions chiffrées, expiration, retour sûr", async () => {
  const stored = await hashPassword("Mayotte976!");
  assert.match(stored, /^scrypt\$16384\$8\$5\$/);
  assert.equal(await verifyPassword("Mayotte976!", stored), true);
  assert.equal(await verifyPassword("mayotte976!", stored), false);
  assert.equal(await verifyPassword("x".repeat(5000), stored), false);
  assert.notEqual(await hashPassword("Mayotte976!"), stored); // sel différent
  assert.equal(needsRehash(stored), false);
  assert.equal(needsRehash("scrypt$1024$8$1$a$b"), true);

  const jar = new CookieJar(new Request("http://localhost/"));
  startSession(jar, { id: 7, role: "admin" });
  const cookie = jar.headers()[0].split(";")[0];
  const req = new Request("http://localhost/compte", { headers: { cookie } });
  assert.deepEqual(getSession(req), { id: 7, role: "admin" });
  assert.equal(getSession(new Request("http://localhost/", { headers: { cookie: cookie.slice(0, -3) + "abc" } })), null);

  const vieux = new CookieJar(new Request("http://localhost/"));
  startSession(vieux, { id: 1 }, { maxAge: -1 });
  assert.equal(getSession(new Request("http://localhost/", { headers: { cookie: vieux.headers()[0].split(";")[0] } })), null);

  endSession(jar);
  assert.match(jar.headers()[0], /Max-Age=0/);

  let redirection = null;
  try {
    requireSession(new Request("http://localhost/compte?onglet=2"));
  } catch (e) {
    redirection = getRedirect(e);
  }
  assert.equal(redirection.url, "/connexion?retour=%2Fcompte%3Fonglet%3D2");
  assert.equal(safeReturnTo("/compte"), "/compte");
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", 42]) assert.equal(safeReturnTo(bad), "/");
});

// ---------------------------------------------------------------- Fichiers

test("fichiers : vrai type lu dans le contenu, tailles, noms sûrs, téléchargement", async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const pdf = new TextEncoder().encode("%PDF-1.7 ...");
  const mp4 = new Uint8Array([0, 0, 0, 0x20, ...new TextEncoder().encode("ftypisom"), 0, 0]);
  assert.equal(detectType(jpeg, "x").mime, "image/jpeg");
  assert.equal(detectType(pdf, "facture.pdf").kind, "pdf");
  assert.equal(detectType(mp4).kind, "video");
  assert.equal(detectType(new TextEncoder().encode("<script>alert(1)</script>"), "photo.jpg"), null); // faux JPEG
  assert.equal(detectType(new TextEncoder().encode("<svg onload=alert(1)>"), "notes.txt"), null); // texte piégé
  assert.equal(detectType(new TextEncoder().encode("nom;prix\nA;1"), "liste.csv").mime, "text/csv");

  assert.equal(parseSize("5 Mo"), 5 * 1024 * 1024);
  assert.equal(parseSize("500 Ko"), 512000);

  const ok = await readUpload(new File([jpeg], "../../etc/passwd.jpg"), { accept: ["image"] });
  assert.equal(ok.ok, true);
  assert.match(ok.name, /^[A-Za-z0-9_-]{16}\.jpg$/); // nom aléatoire
  assert.equal(ok.originalName, "passwd.jpg"); // chemin retiré
  assert.equal((await readUpload(new File([pdf], "cv.pdf"), { accept: ["image"] })).ok, false);
  assert.equal((await readUpload(new File([pdf], "cv.pdf"), { accept: ["pdf"], maxSize: 5 })).error.includes("trop lourd"), true);
  assert.equal((await readUpload(null)).ok, false);
  assert.equal(safeFileName("..\\.htaccess"), "htaccess");

  const res = download(pdf, { name: "Facture n°42 — été.pdf" });
  assert.equal(res.headers.get("content-type"), "application/pdf");
  assert.match(res.headers.get("content-disposition"), /^attachment; filename="Facture n_42 _ _t_.pdf"; filename\*=UTF-8''Facture%20n%C2%B042%20%E2%80%94%20%C3%A9t%C3%A9\.pdf$/);
  assert.match(res.headers.get("content-security-policy"), /sandbox/);
});

// ---------------------------------------------------------------- Rendu

test("For, Show et model : rendu serveur", async () => {
  const items = signal([{ id: 1, nom: "A" }, { id: 2, nom: "B" }]);
  assert.equal(await html(h(For, { each: items, key: (x) => x.id, children: (x) => h("li", { children: x.nom }) })), "<li>A</li><li>B</li>");
  assert.equal(await html(h(For, { each: [], fallback: h("p", { children: "Vide" }), children: () => null })), "<p>Vide</p>");
  assert.equal(await html(h(Show, { when: () => false, fallback: "non", children: "oui" })), "non");
  assert.equal(await html(h(Show, { when: signal({ n: 3 }), children: (v) => `n=${v.n}` })), "n=3");

  const nom = signal('Ali "le grand"');
  assert.equal(await html(h("input", { model: nom })), '<input value="Ali &quot;le grand&quot;">');
  assert.equal(await html(h("input", { type: "checkbox", model: signal(true) })), '<input type="checkbox" checked>');
  assert.equal(await html(h("textarea", { model: signal("<b>") })), "<textarea>&lt;b&gt;</textarea>");
  const sel = await html(h("select", { model: signal("2"), children: [h("option", { value: "1", children: "Un" }), h("option", { value: "2", children: "Deux" })] }));
  assert.equal(sel, '<select><option value="1">Un</option><option value="2" selected>Deux</option></select>');
});

test("Video, Audio, Pdf : réglages rapides et accessibles", async () => {
  const v = await html(h(Video, { src: "/v.mp4", poster: "/p.jpg", width: 1280, height: 720, title: "Démo" }));
  assert.match(v, /<video [^>]*poster="\/p\.jpg"/);
  assert.match(v, /playsinline/);
  assert.match(v, /preload="none"/);
  assert.match(v, /controls/);
  assert.match(v, /<source src="\/v\.mp4" type="video\/mp4">/);
  const gif = await html(h(Video, { src: "/boucle.webm", gif: true }));
  for (const a of ["autoplay", "muted", "loop", "playsinline"]) assert.match(gif, new RegExp(` ${a}`));
  assert.doesNotMatch(gif, / controls/);
  const a = await html(h(Audio, { src: "/s.mp3", title: "Podcast" }));
  assert.match(a, /<audio controls preload="none" title="Podcast"/);
  assert.match(a, /type="audio\/mpeg"/);
  assert.match(await html(h(Pdf, { src: "/c.pdf", title: "Catalogue" })), /<iframe src="\/c\.pdf" title="Catalogue" loading="lazy"/);
});

test("Range : lecture par morceaux (vidéo, Safari)", () => {
  assert.deepEqual(parseRange("bytes=0-9", 100), { start: 0, end: 9 });
  assert.deepEqual(parseRange("bytes=90-", 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange("bytes=-10", 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange("bytes=0-500", 100), { start: 0, end: 99 });
  assert.equal(parseRange("bytes=200-300", 100), "invalide");
  assert.equal(parseRange("bytes=0-1,5-6", 100), null); // plusieurs plages : fichier entier
});

// ---------------------------------------------------------------- Serveur complet

const FICHIERS = {
  "app/middleware.ts": `
    export const matcher = ["/admin/*"];
    export default function middleware({ pathname, cookies }) {
      if (cookies.get("role") !== "admin") return Response.redirect(new URL("/connexion", "http://localhost"), 307);
    }`,
  "app/admin/page.tsx": `export default () => <h1>ZONE ADMIN</h1>;`,
  "app/connexion/page.tsx": `
    import { redirect } from "@toufatech/lux";
    import { startSession } from "@toufatech/lux/auth";
    export default () => <form method="post"><button>Entrer</button></form>;
    export async function action({ cookies }) {
      startSession(cookies, { id: 1 });
      cookies.set("vu", "oui");
      redirect("/compte");
    }`,
  "app/compte/page.tsx": `
    import { requireSession } from "@toufatech/lux/auth";
    export default ({ request }) => { const s = requireSession(request); return <h1>Compte {s.id}</h1>; };`,
  "app/produits/page.tsx": `
    export const cache = { ttl: 60, tags: ["produits"] };
    export default () => <p>{String(Date.now()) + Math.random()}</p>;`,
  "app/frais/page.tsx": `
    export const cache = { ttl: 0.2, stale: 60 };
    export default () => <p>{String(Date.now()) + Math.random()}</p>;`,
  "app/api/vider/route.ts": `
    import { revalidateTag } from "@toufatech/lux/cache";
    export function POST() { return Response.json({ videes: revalidateTag("produits") }); }`,
  "app/plante/page.tsx": `export default () => { throw new Error("mot de passe base = 1234"); };`,
  "app/plante/error.tsx": `export default ({ error }) => <div class="erreur">Oups ({error.reference}) {error.message}</div>;`,
  "app/media/page.tsx": `
    import { Image } from "@toufatech/lux";
    export default () => <Image src="/anim.gif" alt="Animation" width={40} height={40} />;`,
  "public/video.mp4": "0123456789ABCDEFGHIJ",
  "public/logo.svg": '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  "app/style/page.tsx": `
    import "./style.scss";
    import "./theme.less";
    import s from "./bloc.module.css";
    export default () => <div class={s.bloc}>stylé</div>;`,
  "app/style/style.scss": `$rouge: #e63946; .titre { color: $rouge; &:hover { color: darken($rouge, 10%); } }`,
  "app/style/theme.less": `@fond: #fff5f4; .carte { background: @fond; .titre { margin: 0; } }`,
  "app/style/bloc.module.css": `.bloc { padding: 4px; }`,
};

test("serveur : middleware sans contournement, action 303 + cookies, sessions, erreurs, cache, médias, Sass/LESS", async (t) => {
  const dir = project(t, FICHIERS, VIDE);
  // Le projet de test utilise les outils installés dans LUX (sass, less, sharp).
  symlinkSync(join(import.meta.dirname, "../../node_modules"), join(dir, "node_modules"), "junction");
  // GIF animé (2 images) pour l'optimiseur
  const sharp = (await import("sharp")).default;
  const frame = (c) => sharp({ create: { width: 40, height: 40, channels: 3, background: c } }).raw().toBuffer();
  const gif = await sharp(Buffer.concat([await frame("#e63946"), await frame("#ffd23f")]), { raw: { width: 40, height: 80, channels: 3, pageHeight: 40 } })
    .gif({ loop: 0 })
    .toBuffer();
  writeFileSync(join(dir, "public", "anim.gif"), gif);

  const { base } = await serve(t, dir, {
    security: { shield: false },
    redirects: [{ from: "/ancien/:slug", to: "/nouveau/:slug", permanent: true }],
    headers: [{ path: "/api/*", headers: { "X-Api": "lux" } }],
  });
  const get = (p, init) => fetch(base + p, { redirect: "manual", ...init });

  // Middleware : toutes les façons d'écrire /admin sont contrôlées.
  for (const p of ["/admin", "//admin", "/admin/", "/%61dmin", "/admin/./", "/x/../admin"]) {
    const r = await get(p);
    const body = await r.text();
    assert.ok(!body.includes("ZONE ADMIN"), `contournement par ${p} (${r.status})`);
  }
  assert.equal((await get("/admin", { headers: { cookie: "role=admin" } })).status, 200);

  // Action : redirection 303 (pas de double envoi) + cookies de session.
  const act = await get("/connexion", { method: "POST", headers: { origin: base, "content-type": "application/x-www-form-urlencoded" }, body: "" });
  assert.equal(act.status, 303);
  assert.equal(act.headers.get("location"), "/compte");
  const set = act.headers.getSetCookie();
  assert.equal(set.length, 2);
  assert.ok(set.some((c) => c.startsWith("lux_session=") && c.includes("HttpOnly")));
  const cookie = set.map((c) => c.split(";")[0]).join("; ");
  assert.match(await (await get("/compte", { headers: { cookie } })).text(), /Compte <!---->1|Compte 1/);
  const sansSession = await get("/compte");
  assert.equal(sansSession.status, 307);
  assert.equal(sansSession.headers.get("location"), "/connexion?retour=%2Fcompte");

  // Page d'erreur : dans le layout, référence, AUCUN détail technique en production.
  const err = await get("/plante");
  const errHtml = await err.text();
  assert.equal(err.status, 500);
  assert.match(errHtml, /data-layout="racine"/);
  assert.match(errHtml, /Oups \([a-z0-9]+\) Une erreur est survenue\./);
  assert.ok(!errHtml.includes("1234"));

  // Cache par étiquettes
  const p1 = await get("/produits");
  assert.equal(p1.headers.get("x-lux-cache"), "MISS");
  const contenu = (t) => /<p>([^<]*)<\/p>/.exec(t)[1];
  const t1 = contenu(await p1.text());
  const p2 = await get("/produits");
  assert.equal(p2.headers.get("x-lux-cache"), "HIT");
  assert.equal(contenu(await p2.text()), t1);
  const vider = await get("/api/vider", { method: "POST", headers: { origin: base } });
  assert.deepEqual(await vider.json(), { videes: 1 });
  assert.equal(vider.headers.get("x-api"), "lux"); // en-têtes de lux.config
  assert.equal((await get("/produits")).headers.get("x-lux-cache"), "MISS");

  // Périmé mais servi pendant le recalcul (stale-while-revalidate)
  const f1 = contenu(await (await get("/frais")).text());
  await new Promise((r) => setTimeout(r, 300));
  const f2 = await get("/frais");
  assert.equal(f2.headers.get("x-lux-cache"), "STALE");
  assert.equal(contenu(await f2.text()), f1);
  await new Promise((r) => setTimeout(r, 100));
  const f3 = await get("/frais");
  assert.equal(f3.headers.get("x-lux-cache"), "HIT");
  assert.notEqual(contenu(await f3.text()), f1); // version recalculée en arrière-plan

  // Redirections de lux.config
  const red = await get("/ancien/mon-article?x=1");
  assert.equal(red.status, 308);
  assert.equal(red.headers.get("location"), "/nouveau/mon-article?x=1");

  // Vidéo : lecture par morceaux
  const part = await get("/video.mp4", { headers: { range: "bytes=10-14" } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 10-14/20");
  assert.equal(await part.text(), "ABCDE");
  assert.equal((await get("/video.mp4", { headers: { range: "bytes=50-60" } })).status, 416);
  assert.equal((await get("/video.mp4")).headers.get("accept-ranges"), "bytes");

  // SVG : servi dans un bac à sable (son script ne peut pas s'exécuter)
  assert.match((await get("/logo.svg")).headers.get("content-security-policy"), /sandbox/);

  // GIF animé → WebP animé
  const media = await (await get("/media")).text();
  assert.match(media, /<source type="image\/webp" srcset="\/_lux\/image\?src=%2Fanim\.gif&amp;w=320&amp;f=webp/);
  const webp = await get("/_lux/image?src=%2Fanim.gif&w=320&f=webp");
  assert.equal(webp.headers.get("content-type"), "image/webp");
  const meta = await sharp(Buffer.from(await webp.arrayBuffer())).metadata();
  assert.equal(meta.pages, 2, "animation conservée");
  assert.equal((await get("/_lux/image?src=%2Fanim.gif&w=320&f=avif")).status, 400);

  // Sass, LESS, CSS Modules
  const style = await (await get("/style")).text();
  assert.match(style, /\.titre\{color:#e63946\}|\.titre \{\s*color: #e63946/);
  assert.match(style, /\.carte \.titre|\.carte\s+\.titre/);
  assert.match(style, /class="bloc_[A-Za-z0-9_-]+"|class="[^"]*bloc/);
});

test("Sass absent : message clair avec la commande d'installation", async (t) => {
  const dir = project(t, { "app/page.tsx": 'import "./a.scss"; export default () => <p>x</p>;', "app/a.scss": "a{color:red}" }, VIDE);
  // Projet isolé : sass n'est pas trouvable depuis ce dossier temporaire.
  mkdirSync(join(dir, "node_modules"), { recursive: true });
  writeFileSync(join(dir, "package.json"), "{}");
  const { build } = await import("../../dist/build/build.js");
  const { resolveConfig } = await import("../../dist/config/config.js");
  await assert.rejects(build({ root: dir, config: resolveConfig({}) }), /npm install -D sass/);
});

test("CSS : images et polices copiées avec empreinte, url publique intacte, CSS minifié, import d'image dans le code", async (t) => {
  const dir = project(t, {
    "app/layout.tsx": 'import "./globals.css"; export default ({ children }) => <main>{children}</main>;',
    "app/globals.css": "/* commentaire retiré */\n@font-face { font-family: Maison; src: url(./maison.woff2) format(\"woff2\"); }\nbody   {  background : url(/fond.png) ;  }\n.motif { background: url(./motif.svg); }\n",
    "app/maison.woff2": "wOF2-faux",
    "app/motif.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>',
    "app/page.tsx": 'import logo from "./logo.png"; export default () => <img src={logo} alt="Logo" />;',
    "app/logo.png": "png-faux",
  }, VIDE);
  const { base } = await serve(t, dir);
  const page = await (await fetch(base + "/")).text();
  const logo = /src="(\/_lux\/assets\/logo-[A-Z0-9]+\.png)"/.exec(page)?.[1];
  assert.ok(logo, "import d'image dans le code");
  const css = /<style[^>]*>([^<]*)<\/style>/.exec(page)[1];
  assert.ok(!css.includes("commentaire") && !css.includes("  "), "CSS minifié");
  assert.match(css, /url\(\/fond\.png\)/);
  const police = /url\((\/_lux\/assets\/maison-[A-Z0-9]+\.woff2)\)/.exec(css)?.[1];
  assert.ok(police, css);
  for (const u of [police, logo, /url\((\/_lux\/assets\/motif-[A-Z0-9]+\.svg)\)/.exec(css)[1]]) {
    const r = await fetch(base + u);
    assert.equal(r.status, 200, u);
    assert.match(r.headers.get("cache-control"), /immutable/);
  }
});
