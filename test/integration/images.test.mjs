// Composant <Image> et service /_lux/image : formats, tailles, cache, sécurité.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { project, serve } from "../helpers.mjs";

async function setup(t) {
  const dir = project(t, {
    "app/galerie/page.tsx": `
      import { Image } from "@toufatech/lux";
      export default () => (<>
        <Image src="/images/photo.jpg" alt="Une photo" width={600} height={400} priority />
        <Image src="https://exemple.com/x.jpg" alt="externe" width={100} height={100} />
      </>);`,
  });
  mkdirSync(join(dir, "public/images"), { recursive: true });
  // Photo de test 2400×1600
  await sharp({ create: { width: 2400, height: 1600, channels: 3, background: { r: 200, g: 120, b: 40 } } })
    .jpeg({ quality: 95 })
    .toFile(join(dir, "public/images/photo.jpg"));
  const { base } = await serve(t, dir);
  return { dir, base };
}

test("<Image> : <picture> AVIF + WebP + original, tailles adaptées, attributs utiles", async (t) => {
  const { base } = await setup(t);
  const html = await (await fetch(base + "/galerie")).text();
  assert.match(html, /<picture><source type="image\/avif" srcset="[^"]+"/);
  assert.match(html, /<source type="image\/webp"/);
  // Largeurs jusqu'à 2× l'affichage (600 → max 1024 dans la liste) ; jamais 1280+
  const srcset = html.match(/type="image\/avif" srcset="([^"]+)"/)[1];
  const widths = [...srcset.matchAll(/ (\d+)w/g)].map((m) => +m[1]);
  assert.deepEqual(widths, [320, 480, 640, 768, 1024]);
  assert.match(srcset, /&amp;v=[a-z0-9]+/, "version du fichier dans l'URL (cache d'un an)");
  assert.match(html, /<img alt="Une photo" width="600" height="400" loading="eager" decoding="async" fetchpriority="high"/);
  // Image externe : affichée telle quelle, sans passer par le serveur
  assert.match(html, /<img alt="externe" width="100" height="100" loading="lazy" decoding="async" src="https:\/\/exemple\.com\/x\.jpg">/);
});

test("/_lux/image : conversion réelle, plus légère, cache disque et navigateur", async (t) => {
  const { dir, base } = await setup(t);
  const html = await (await fetch(base + "/galerie")).text();
  const avifUrl = html.match(/type="image\/avif" srcset="([^ ]+) 320w/)[1].replace(/&amp;/g, "&");
  const r = await fetch(base + avifUrl);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/avif");
  assert.match(r.headers.get("cache-control"), /immutable/);
  const buf = Buffer.from(await r.arrayBuffer());
  const meta = await sharp(buf).metadata();
  assert.equal(meta.width, 320);
  assert.ok(buf.length < 10_000, `AVIF 320 px léger (${buf.length} octets)`);
  assert.ok(readdirSync(join(dir, ".lux-cache/images")).some((f) => f.endsWith(".avif")), "gardée sur disque");
  // ETag → 304
  const again = await fetch(base + avifUrl, { headers: { "if-none-match": r.headers.get("etag") } });
  assert.equal(again.status, 304);
  // jamais agrandie au-delà de l'original
  const big = await fetch(`${base}/_lux/image?src=%2Fimages%2Fphoto.jpg&w=1920&f=webp`);
  assert.equal((await sharp(Buffer.from(await big.arrayBuffer())).metadata()).width, 1920);
});

test("/_lux/image : attaques refusées (SSRF, traversée, tailles arbitraires, formats)", async (t) => {
  const { base } = await setup(t);
  const code = async (qs) => (await fetch(`${base}/_lux/image?${qs}`)).status;
  assert.equal(await code("src=https%3A%2F%2Fevil.com%2Fx.jpg&w=640&f=webp"), 400, "URL externe (SSRF)");
  assert.equal(await code("src=%2F%2Fevil.com%2Fx.jpg&w=640&f=webp"), 400, "URL //");
  assert.equal(await code("src=%2F..%2F..%2Fpackage.json&w=640&f=webp"), 400, "pas une image");
  assert.equal(await code("src=%2F..%2Fapp%2Fx.jpg&w=640&f=webp"), 404, "traversée → hors de public/");
  assert.equal(await code("src=%2F.env.jpg&w=640&f=webp"), 404, "fichier caché");
  assert.equal(await code("src=%2Fimages%2Fphoto.jpg&w=1234&f=webp"), 400, "largeur non prévue");
  assert.equal(await code("src=%2Fimages%2Fphoto.jpg&w=99999&f=webp"), 400, "largeur géante");
  assert.equal(await code("src=%2Fimages%2Fphoto.jpg&w=640&f=gif"), 400, "format non prévu");
  assert.equal(await code("src=%2Fimages%2Fabsente.jpg&w=640&f=webp"), 404);
});
