// Corail : le compilateur seul (vocabulaire, sécurité, contraste, composants).
import { test } from "node:test";
import assert from "node:assert/strict";
import { compilerCorail, contraste, moduleCorail, typesCorail, CorailErreur } from "../../dist/corail/compile.js";

const SRC = `couleurs
  marque #0E7C7B

bouton
  fond marque
  texte blanc
  espace 2 4
  arrondi
  survol
    fond lagon-fonce
  contour
    fond transparent
    bord lagon
    texte lagon

galerie
  grille 220
  ecart 5
  mobile
    ecart 2
`;

test("corail : blocs, variantes, états et thème deviennent du CSS", () => {
  const r = compilerCorail(SRC, { fichier: "app/accueil.corail" });
  const b = r.classes.bouton, c = r.classes["bouton-contour"];
  assert.match(b, /^accueil_bouton_[0-9a-z]{5}$/);
  assert.ok(r.css.includes(":root{--corail-marque:#0E7C7B}"));
  assert.ok(r.css.includes(`.${b}{background:var(--corail-marque);color:var(--corail-blanc, #FFFFFF);padding:.5rem 1rem;border-radius:.75rem}`));
  assert.ok(r.css.includes(`.${b}:hover{background:var(--corail-lagon-fonce, #0A5E5D)}`));
  assert.ok(r.css.includes(`.${b}.${c}{background:transparent;border:1px solid var(--corail-lagon, #0C7271);color:var(--corail-lagon, #0C7271)}`));
  assert.ok(r.css.includes(`.${b}:focus-visible{outline:3px solid`), "contour de focus automatique sur un bouton");
  assert.ok(r.css.includes("grid-template-columns:repeat(auto-fit, minmax(min(220px, 100%), 1fr));gap:1.5rem"));
  assert.ok(r.css.includes(`@media (max-width: 640px){.${r.classes.galerie}{gap:.5rem}}`));
  assert.deepEqual(r.blocs.map((x) => [x.composant, x.balise, x.variantes.map((v) => v.prop)]), [["Bouton", "button", ["contour"]], ["Galerie", "div", []]]);
});

test("corail : même fichier → mêmes noms de classes (serveur, navigateur, simulateur)", () => {
  const a = compilerCorail(SRC, { fichier: "app/accueil.corail", id: "app/accueil.corail" });
  const b = compilerCorail(SRC, { fichier: "app/accueil.corail", id: "app/accueil.corail" });
  const c = compilerCorail(SRC, { fichier: "app/accueil.corail", id: "components/accueil.corail" });
  assert.deepEqual(a.classes, b.classes);
  assert.notEqual(a.classes.bouton, c.classes.bouton, "deux fichiers de même nom ne se mélangent pas");
});

test("corail : les valeurs dangereuses sont refusées", () => {
  for (const v of ["url(https://pirate.yt/x.png)", "red;}body{display:none", "expression(alert(1))", "red !important", "#fff/*", "image-set(x)"]) {
    assert.throws(() => compilerCorail(`carte\n  fond ${v}`, { fichier: "t.corail" }), CorailErreur, v);
    assert.throws(() => compilerCorail(`carte\n  background ${v}`, { fichier: "t.corail" }), CorailErreur, v);
  }
  assert.throws(() => compilerCorail("piege\n  balise script", { fichier: "t.corail" }), /sécurité/);
  assert.throws(() => compilerCorail("piege\n  balise iframe", { fichier: "t.corail" }), /sécurité/);
});

test("corail : erreurs claires, avec la ligne et une suggestion", () => {
  const err = (src) => { try { compilerCorail(src, { fichier: "t.corail" }); } catch (e) { return e; } assert.fail("pas d'erreur"); };
  const e = err("carte\n  espace 4\n  fnod lagon");
  assert.equal(e.ligne, 3);
  assert.match(e.message, /mot inconnu « fnod » : voulais-tu dire « fond » \?/);
  assert.match(err("carte\n\tfond blanc").message, /tabulation/);
  assert.match(err("carte\n   fond blanc").message, /2 espaces/);
  assert.match(err("carte\n  espace 12").message, /0 à 8/);
  assert.match(err("carte\n  fond blanc\ncarte\n  fond noir").message, /existe déjà/);
  assert.match(err("Carte\n  fond blanc").message, /minuscules/);
});

test("corail : alerte quand le texte est peu lisible sur son fond", () => {
  const r = compilerCorail("alerte\n  fond soleil\n  texte blanc\nok\n  fond lagon\n  texte blanc", { fichier: "t.corail" });
  assert.equal(r.avertissements.length, 1);
  assert.equal(r.avertissements[0].ligne, 1);
  assert.match(r.avertissements[0].texte, /alerte : .*contraste 1,9/);
  assert.ok(contraste("#000000", "#FFFFFF") > 20.9);
});

test("corail : le module donne un composant par bloc, variantes en simples mots", async () => {
  const r = compilerCorail(SRC, { fichier: "app/accueil.corail" });
  const code = moduleCorail(r, null, "data:text/javascript,export const jsx=(t,p)=>({t,p})");
  const m = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
  const v = m.Bouton({ contour: true, class: "large", type: "submit", children: "Réserver" });
  assert.equal(v.t, "button");
  assert.equal(v.p.class, `${r.classes.bouton} ${r.classes["bouton-contour"]} large`);
  assert.equal(v.p.type, "submit");
  assert.equal(v.p.contour, undefined, "la variante ne finit pas en attribut HTML");
  assert.equal(m.Bouton({}).p.class, r.classes.bouton);
  assert.equal(m.default.galerie, r.classes.galerie);
  assert.match(typesCorail(r), /export declare function Bouton\(props: \{ \/\*\* variante contour \*\/ contour\?: boolean;/);
});

test("corail : animations et effets modernes (apparition, survol qui soulève, verre, dégradé, carrousel)", () => {
  const r = compilerCorail("entete\n  collant\n  fond blanc 80\n  flou\n\ncarte\n  apparition zoom\n  douceur\n  survol\n    monte 6\n    grossit 2\n\nhero\n  degrade lagon nuit\n\nrayon\n  defile\n\nphoto\n  couvre\n  ratio 4/3\n", { fichier: "a.corail" });
  const c = (b) => "." + r.classes[b];
  assert.ok(r.css.includes(`${c("entete")}{position:sticky;top:0;z-index:10;background:color-mix(in srgb, var(--corail-blanc, #FFFFFF) 80%, transparent);-webkit-backdrop-filter:blur(14px)`));
  assert.ok(r.css.includes(`${c("carte")}:hover{transform:translateY(-6px) scale(1.02)}`));
  assert.ok(r.css.includes("@keyframes corail-zoom{from{opacity:0;scale:.94}"), "l'apparition anime translate/scale, pas transform : le survol reste libre");
  assert.ok(r.css.includes(`@supports (animation-timeline: view()){${c("carte")}{animation-timeline:view()`));
  assert.ok(r.css.includes(`@media (prefers-reduced-motion: reduce){${c("carte")}{animation:none}}`));
  assert.ok(r.css.includes(`${c("hero")}{background:linear-gradient(135deg, var(--corail-lagon, #0C7271), var(--corail-nuit, #13232B))}`));
  assert.ok(r.css.includes(`${c("rayon")}>*{flex:0 0 auto;scroll-snap-align:start}`));
  assert.ok(r.css.includes("object-fit:cover;aspect-ratio:4 / 3"));
  assert.throws(() => compilerCorail("x\n  apparition volante", { fichier: "t.corail" }), /bas, gauche, droite, zoom, fondu/);
  assert.throws(() => compilerCorail("x\n  fond blanc 180", { fichier: "t.corail" }), /pourcentage/);
});
