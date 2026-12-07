// Attaques XSS et liens dangereux.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToString } from "../../dist/render/render.js";
import { jsx } from "../../dist/core/jsx-runtime.js";
import { ctx } from "../helpers.mjs";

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

test("sécurité : liens javascript: neutralisés, redirection ouverte bloquée", async () => {
  const { safeUrl } = await import("../../dist/security/url.js");
  for (const bad of ["javascript:alert(1)", " JaVa\tScRiPt:alert(1)", "vbscript:x", "data:text/html,<script>"]) {
    assert.match(safeUrl(bad), /^about:blank/, bad);
  }
  assert.equal(safeUrl("/blog"), "/blog");
  assert.equal(safeUrl("https://toufatech.com"), "https://toufatech.com");
  const html = await renderToString(jsx("a", { href: "javascript:alert(1)", children: "x" }), ctx());
  assert.doesNotMatch(html, /javascript/);
  const { isLocalUrl } = await import("../../dist/router/navigation.js");
  assert.ok(isLocalUrl("/merci"));
  assert.ok(!isLocalUrl("//pirate.example"));
  assert.ok(!isLocalUrl("https://pirate.example"));
  assert.ok(!isLocalUrl("/\\pirate.example"));
});
