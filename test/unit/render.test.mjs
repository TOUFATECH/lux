// Rendu serveur : JSX → HTML, îlots, rendu parallèle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToString, island } from "../../dist/render/render.js";
import { jsx, Fragment } from "../../dist/core/jsx-runtime.js";
import { signal } from "../../dist/core/signals.js";
import { ctx } from "../helpers.mjs";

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
