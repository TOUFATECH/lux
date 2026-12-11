// Corail dans un vrai projet : build, page rendue, îlot, types pour l'éditeur, erreurs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "../../dist/build/build.js";
import { project, serve } from "../helpers.mjs";

const VIDE = join(import.meta.dirname, "../fixtures/vide");
const FICHIERS = {
  "app/theme.corail": "couleurs\n  marque #0E7C7B\n\npage\n  fond sable\n",
  "app/accueil.corail": [
    "bouton", "  fond marque", "  texte blanc", "  arrondi", "  survol", "    fond lagon-fonce",
    "  contour", "    fond transparent", "    bord marque", "    texte marque",
    "", "carte", "  espace 4", "  ombre douce", "  pile", "",
  ].join("\n"),
  "app/page.tsx": `
    import "./theme.corail";
    import { Bouton, Carte } from "./accueil.corail";
    import Panier from "../components/Panier";
    export default () => (
      <Carte id="c">
        <Bouton id="b1">Réserver</Bouton>
        <Bouton id="b2" contour type="submit">Infos</Bouton>
        <Panier />
      </Carte>
    );`,
  "components/Panier.tsx": `"use client";
    import { signal } from "@toufatech/lux";
    import { Bouton } from "../app/accueil.corail";
    export default function Panier() {
      const n = signal(0);
      return <Bouton id="ilot" contour onClick={() => n.set(n() + 1)}>Panier ({n})</Bouton>;
    }`,
};

test("corail : composants rendus côté serveur, CSS de la page, îlot et types", async (t) => {
  const dir = project(t, FICHIERS, VIDE);
  const { base } = await serve(t, dir);
  const html = await (await fetch(base + "/")).text();
  const b = /<button id="b1" class="(accueil_bouton_[0-9a-z]{5})">Réserver<\/button>/.exec(html);
  assert.ok(b, html);
  assert.match(html, new RegExp(`<button id="b2" type="submit" class="${b[1]} accueil_bouton_contour_[0-9a-z]{5}">Infos</button>`));
  assert.match(html, /<div id="c" class="accueil_carte_[0-9a-z]{5}">/);
  // Le CSS de la page (écrit dans la page ou en fichier) contient le thème et les règles.
  const links = [...html.matchAll(/href="(\/_lux\/css\/[^"]+)"/g)].map((m) => m[1]);
  let css = [...html.matchAll(/<style[^>]*>([^<]*)<\/style>/g)].map((m) => m[1]).join("");
  for (const l of links) css += await (await fetch(base + l)).text();
  assert.match(css, /--corail-marque:#0e7c7b|--corail-marque:#0E7C7B/i);
  assert.ok(css.includes(`.${b[1]}:hover`), css);
  assert.ok(css.includes(`.${b[1]}:focus-visible`));
  // L'îlot : rendu côté serveur avec les mêmes classes, et son JS les connaît aussi.
  assert.match(html, new RegExp(`<button id="ilot" class="${b[1]} accueil_bouton_contour_`));
  const js = readdirSync(join(dir, ".lux", "client"), { recursive: true }).filter((f) => String(f).endsWith(".js")).map((f) => readFileSync(join(dir, ".lux", "client", String(f)), "utf8")).join("\n");
  assert.ok(js.includes(b[1]), "le JavaScript de l'îlot utilise les mêmes noms de classes");
  // Types pour l'éditeur, à côté du fichier.
  const dts = readFileSync(join(dir, "app/accueil.corail.d.ts"), "utf8");
  assert.match(dts, /export declare function Bouton\(props: \{ \/\*\* variante contour \*\/ contour\?: boolean;/);
  assert.match(dts, /export declare function Carte\(/);
});

test("corail : une faute arrête le build avec la ligne et une suggestion", async (t) => {
  const dir = project(t, FICHIERS, VIDE);
  writeFileSync(join(dir, "app/accueil.corail"), "bouton\n  fond lagon\n  arondi\n");
  await assert.rejects(build({ root: dir }), /accueil\.corail:3.*mot inconnu « arondi » : voulais-tu dire « arrondi » \?/s);
  writeFileSync(join(dir, "app/accueil.corail"), "bouton\n  fond url(https://pirate.yt/x)\n");
  await assert.rejects(build({ root: dir }), /sécurité/);
  assert.ok(!existsSync(join(dir, ".lux-next")));
});
