// Accès à la requête et au chemin dans les pages/layouts, et filet de sécurité du cache.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkProject } from "../../dist/security/check.js";
import { project, serve } from "../helpers.mjs";

const LAYOUT = `
const LIENS = [["/", "Accueil"], ["/infos", "Infos"]];
export default function L({ children, pathname }) {
  return (<><nav>{LIENS.map(([href, label]) => <a href={href} aria-current={pathname === href ? "page" : undefined}>{label}</a>)}</nav>{children}</>);
}`;

test("pages et layouts reçoivent request et pathname ; le développeur lit ses cookies", async (t) => {
  const dir = project(t, {
    "app/layout.tsx": LAYOUT,
    "app/infos/page.tsx": `
      export default function P({ request, pathname }) {
        const cookie = request.headers.get("cookie") ?? "";
        const prenom = /(?:^|; )prenom=([^;]+)/.exec(cookie)?.[1] ?? "inconnu";
        return <p id="r">{pathname} — {decodeURIComponent(prenom)}</p>;
      }`,
  });
  const { base } = await serve(t, dir);
  const html = await (await fetch(base + "/infos", { headers: { cookie: "a=1; prenom=Fatima" } })).text();
  assert.match(html, /<p id="r">\/infos — Fatima<\/p>/);
  assert.match(html, /<a href="\/infos" aria-current="page">Infos<\/a>/);
  assert.match(html, /<a href="\/">Accueil<\/a>/);
});

test("cache : une page qui lit la requête n'est jamais mise en cache (pas de fuite entre clients)", async (t) => {
  const dir = project(t, {
    "app/compte/page.tsx": `
      export const cache = 60;
      export default function P({ request }) {
        return <p id="c">{request.headers.get("cookie") ?? "vide"}</p>;
      }`,
    "app/catalogue/page.tsx": `
      export const cache = 60;
      export default function P() { return <p>catalogue</p>; }`,
  });
  const { base } = await serve(t, dir);
  const a = await fetch(base + "/compte", { headers: { cookie: "client=A" } });
  const b = await fetch(base + "/compte", { headers: { cookie: "client=B" } });
  assert.match(await a.text(), /client=A/);
  assert.match(await b.text(), /client=B/, "le client B ne doit jamais voir la page du client A");
  assert.equal(b.headers.get("x-lux-cache"), "BYPASS");
  // Une page qui ne lit pas la requête reste en cache normalement
  await fetch(base + "/catalogue");
  assert.equal((await fetch(base + "/catalogue")).headers.get("x-lux-cache"), "HIT");
});

test("LUX Check : alerte si une page en cache lit la requête, ou si son layout la lit", (t) => {
  const dir = project(t, {
    "app/a/page.tsx": "export const cache = 60;\nexport default ({ request }) => <p>{request.url}</p>;\n",
    "app/boutique/layout.tsx": "export default ({ children, request }) => <>{request.headers.get('cookie')}{children}</>;\n",
    "app/boutique/produits/page.tsx": "export const cache = 60;\nexport default () => <p>produits</p>;\n",
    "app/libre/page.tsx": "export const cache = 60;\nexport default () => <p>ok</p>;\n",
    // Faux positifs à éviter : request dans un commentaire ou dans l'action (jamais en cache)
    "app/achat/page.tsx": "// lit la request ? non\nexport const cache = 60;\nexport async function action({ request }) { if (request.headers.get('x')) { return { ok: true }; } return {}; }\nexport default () => <p>achat</p>;\n",
  });
  const f = checkProject(dir).filter((x) => /en cache/.test(x.message));
  const files = f.map((x) => x.file.replace(/\\/g, "/")).sort();
  assert.deepEqual(files, ["app/a/page.tsx", "app/boutique/produits/page.tsx"]);
  assert.match(f.find((x) => x.file.includes("boutique")).message, /layout qui lit la requête/);
});

test("request.url porte le vrai protocole : https derrière un proxy de confiance seulement", async (t) => {
  const files = { "app/proto/page.tsx": "export default ({ request }) => <p id='u'>{new URL(request.url).protocol}</p>;\n" };
  const direct = await serve(t, project(t, files));
  const spoof = await (await fetch(direct.base + "/proto", { headers: { "x-forwarded-proto": "https" } })).text();
  assert.match(spoof, /<p id="u">http:<\/p>/, "sans trustProxy, l'en-tête est ignoré (pas de falsification)");
  const proxied = await serve(t, project(t, files), { server: { trustProxy: true } });
  const viaProxy = await (await fetch(proxied.base + "/proto", { headers: { "x-forwarded-proto": "https" } })).text();
  assert.match(viaProxy, /<p id="u">https:<\/p>/);
});
