// Tests de sécurité de LUX : chaque protection est vérifiée par une vraie attaque.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { build } from "../dist/build.js";
import { createLuxServer } from "../dist/server.js";
import { renderToString } from "../dist/render.js";
import { jsx } from "../dist/jsx-runtime.js";
import { checkProject, findSecrets } from "../dist/check.js";

const EXAMPLE = join(import.meta.dirname, "../example");
const ctx = (nonce) => ({ islands: new Set(), nonce });

/** Copie l'exemple dans un dossier temporaire et applique des modifications. */
function project(t, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "lux-secu-"));
  cpSync(EXAMPLE, dir, { recursive: true, filter: (p) => !p.includes(".lux") });
  for (const [f, content] of Object.entries(files)) {
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), content);
  }
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function serve(t, dir) {
  await build({ root: dir });
  const lux = createLuxServer({ root: dir });
  await new Promise((ok) => lux.server.listen(0, ok));
  t.after(() => lux.server.close());
  return lux.server.address().port;
}

/** Requête HTTP brute (pour forger l'en-tête Host, ce que fetch interdit). */
function raw(port, request) {
  return new Promise((ok) => {
    import("node:net").then(({ connect }) => {
      const s = connect(port, "127.0.0.1", () => s.write(request));
      let data = "";
      s.on("data", (d) => (data += d));
      s.on("end", () => ok(data));
      s.on("error", () => ok(data));
      setTimeout(() => s.destroy(), 1500);
    });
  });
}

test("XSS : 20 charges d'attaque classiques restent inoffensives", async () => {
  const payloads = [
    "<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "\"><svg onload=alert(1)>",
    "'><script>alert(1)</script>", "javascript:alert(1)", "<iframe src=javascript:alert(1)>",
    "<body onload=alert(1)>", "</title><script>alert(1)</script>", "<a href=\"javascript:alert(1)\">x</a>",
    "<script>alert(1)</script>", "<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>",
    "<details open ontoggle=alert(1)>", "\" autofocus onfocus=alert(1) x=\"", "' onmouseover='alert(1)",
    "<scr<script>ipt>alert(1)</script>", "%3Cscript%3Ealert(1)%3C/script%3E", "<object data=javascript:alert(1)>",
    "<embed src=javascript:alert(1)>", "{{constructor.constructor('alert(1)')()}}", "<style>@import'javascript:alert(1)'</style>",
  ];
  for (const p of payloads) {
    const html = await renderToString(
      jsx("div", { title: p, "data-x": p, children: jsx("a", { href: p, children: p }) }),
      ctx(),
    );
    // Structure stricte : une fois les valeurs entre guillemets retirées, il ne doit
    // rester QUE nos balises et nos attributs (aucune balise ni attribut injecté).
    const skeleton = html.replace(/="[^"]*"/g, '=""');
    assert.match(skeleton, /^<div title="" data-x=""><a href="">[^<>]*<\/a><\/div>$/, p);
    // Le vrai attribut href de la balise <a> ne doit jamais exécuter de code.
    const href = html.match(/<a href="([^"]*)"/)[1].replace(/&[a-z]+;/g, "");
    assert.doesNotMatch(href, /^\s*(javascript|vbscript|data):/i, p);
  }
});

test("<style>/<script> : CSS intact, sortie de balise impossible, nonce ajouté", async () => {
  const css = await renderToString(jsx("style", { children: "a > b { color: red }" }), ctx("N0NCE"));
  assert.equal(css, '<style nonce="N0NCE">a > b { color: red }</style>');
  const evil = await renderToString(jsx("style", { children: "</style><script>alert(1)</script>" }), ctx());
  assert.doesNotMatch(evil, /<\/style><script>/);
  const js = await renderToString(jsx("script", { children: 'let s = "</script><img src=x>"' }), ctx("N"));
  assert.equal((js.match(/<\/script>/g) || []).length, 1);
});

test("Attributs dangereux : srcdoc supprimé, target=_blank sécurisé", async () => {
  const f = await renderToString(jsx("iframe", { srcdoc: "<script>alert(1)</script>" }), ctx());
  assert.equal(f, "<iframe></iframe>");
  const a = await renderToString(jsx("a", { href: "https://x.fr", target: "_blank", children: "x" }), ctx());
  assert.match(a, /rel="noopener noreferrer"/);
});

test("Injection d'en-tête Host : refusée ; LUX_ALLOWED_HOSTS respecté", async (t) => {
  const port = await serve(t, project(t));
  const forged = await raw(port, 'GET /robots.txt HTTP/1.1\r\nHost: pirate.example"><script>\r\nConnection: close\r\n\r\n');
  assert.match(forged, /^HTTP\/1\.1 400/);
  assert.doesNotMatch(forged, /pirate/);
  process.env.LUX_ALLOWED_HOSTS = "toufatech.com";
  t.after(() => delete process.env.LUX_ALLOWED_HOSTS);
  const other = await raw(port, "GET / HTTP/1.1\r\nHost: pirate.example\r\nConnection: close\r\n\r\n");
  assert.match(other, /^HTTP\/1\.1 421/);
  const good = await raw(port, "GET / HTTP/1.1\r\nHost: toufatech.com\r\nConnection: close\r\n\r\n");
  assert.match(good, /^HTTP\/1\.1 200/);
});

test("Lien symbolique dans public/ vers l'extérieur : non servi", async (t) => {
  const dir = project(t);
  writeFileSync(join(tmpdir(), "lux-secret.txt"), "SECRET");
  symlinkSync(join(tmpdir(), "lux-secret.txt"), join(dir, "public", "fuite.txt"));
  const port = await serve(t, dir);
  const r = await fetch(`http://localhost:${port}/fuite.txt`);
  assert.notEqual(await r.text(), "SECRET");
});

test("Cache de page : nouveau nonce CSP à chaque réponse", async (t) => {
  const port = await serve(t, project(t));
  const nonce = async () => (await fetch(`http://localhost:${port}/a-propos`)).headers.get("content-security-policy").match(/nonce-([^']+)/)[1];
  const a = await nonce();
  const b = await nonce(); // servie depuis le cache
  assert.notEqual(a, b);
});

test("Build : clé secrète dans un composant client → build refusé", async (t) => {
  const dir = project(t, {
    "components/Pay.tsx": '"use client";\nconst KEY = "sk_live_' + "a".repeat(24) + '";\nexport default () => <p>{KEY}</p>;\n',
  });
  await assert.rejects(build({ root: dir }), /LUX Check/);
});

test("Build : clé Supabase service_role dans le JS public → build refusé", async (t) => {
  const payload = Buffer.from(JSON.stringify({ role: "service_role", iss: "supabase" })).toString("base64url");
  const jwt = `eyJhbGciOiJIUzI1NiJ9.${payload}.c2lnbmF0dXJlc2lnbmF0dXJl`;
  assert.equal(findSecrets(jwt).length, 1);
  const dir = project(t, { "components/Db.tsx": `"use client";\nexport default () => <p>${jwt}</p>;\n` });
  await assert.rejects(build({ root: dir }), /LUX Check|service_role/);
});

test("Build : process.env privé lu dans le navigateur → refusé ; LUX_PUBLIC_ autorisé", async (t) => {
  const bad = project(t, {
    "components/Env.tsx": '"use client";\nexport default () => <p>{process.env.DATABASE_URL}</p>;\n',
    "app/env/page.tsx": 'import E from "../../components/Env";\nexport default () => <E />;\n',
  });
  await assert.rejects(build({ root: bad }), /LUX_PUBLIC_/);

  process.env.LUX_PUBLIC_SITE = "toufatech";
  t.after(() => delete process.env.LUX_PUBLIC_SITE);
  const good = project(t, { "components/Env.tsx": '"use client";\nexport default () => <p>{process.env.LUX_PUBLIC_SITE}</p>;\n' });
  mkdirSync(join(good, "app/env"), { recursive: true });
  writeFileSync(join(good, "app/env/page.tsx"), 'import E from "../../components/Env";\nexport default () => <E />;\n');
  await build({ root: good });
});

test("Build : fichier .server ou server-only importé côté client → refusé", async (t) => {
  const a = project(t, {
    "lib/db.server.ts": 'export const db = "connexion";\n',
    "components/Fuite.tsx": '"use client";\nimport { db } from "../lib/db.server";\nexport default () => <p>{db}</p>;\n',
    "app/fuite/page.tsx": 'import F from "../../components/Fuite";\nexport default () => <F />;\n',
  });
  await assert.rejects(build({ root: a }), /fichier serveur/);
  const b = project(t, {
    "lib/admin.ts": 'import "@toufatech/lux/server-only";\nexport const admin = 1;\n',
    "components/Fuite.tsx": '"use client";\nimport { admin } from "../lib/admin";\nexport default () => <p>{admin}</p>;\n',
    "app/fuite/page.tsx": 'import F from "../../components/Fuite";\nexport default () => <F />;\n',
  });
  await assert.rejects(build({ root: b }), /server-only/);
});

test("Build : fichier .env dans public/ → refusé", async (t) => {
  const dir = project(t, { "public/.env": "SECRET=1\n" });
  await assert.rejects(build({ root: dir }), /LUX Check/);
});

test("LUX Check : injection SQL, commande, eval, innerHTML détectés", (t) => {
  const dir = project(t, {
    "app/api/x/route.ts": [
      "import { exec } from 'node:child_process';",
      "export async function GET(req: Request) {",
      "  const id = new URL(req.url).searchParams.get('id');",
      "  const q = `SELECT * FROM users WHERE id = ${id}`;",
      "  exec(`convert ${id}.png`);",
      "  eval(id!);",
      "  return Response.json({ q });",
      "}",
    ].join("\n"),
  });
  const msgs = checkProject(dir).map((f) => f.message).join("\n");
  assert.match(msgs, /injection SQL/);
  assert.match(msgs, /injection de commande/);
  assert.match(msgs, /eval/);
});

test("Cookies : sécurisés par défaut, injection d'en-tête impossible", async () => {
  const { setCookie, getCookies } = await import("../dist/cookies.js");
  assert.equal(setCookie("session", "a b"), "session=a%20b; Path=/; HttpOnly; Secure; SameSite=Lax");
  assert.match(setCookie("x", "v\r\nSet-Cookie: admin=1"), /^x=v%0D%0ASet-Cookie%3A%20admin%3D1;/);
  assert.throws(() => setCookie("a\r\nb", "v"));
  const c = getCookies(new Request("http://x", { headers: { cookie: "__proto__=1; s=%C3%A9t%C3%A9" } }));
  assert.equal(c.s, "été");
  assert.equal(Object.getPrototypeOf(c), null);
});

test("Robots démasqués par formulaire → IP bannie automatiquement", async (t) => {
  // Serveur dans un processus séparé : le bannissement ne pollue pas les autres tests.
  const dir = project(t);
  await build({ root: dir });
  const port = 30000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [join(import.meta.dirname, "../bin/lux.js"), "start", dir, "--port", String(port)], {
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
