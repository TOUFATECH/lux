// Corail : le style de LUX, écrit en mots simples dans des fichiers .corail.
//
//   bouton                    ← un bloc = une classe CSS + un composant <Bouton>
//     fond lagon              ← une ligne = un mot et sa valeur
//     texte blanc
//     arrondi
//     survol                  ← un état (survol, focus, mobile, sombre…)
//       fond lagon-fonce
//     contour                 ← tout autre bloc imbriqué = une variante : <Bouton contour>
//       fond transparent
//
// Le fichier est transformé en CSS pur pendant la compilation : rien ne s'exécute dans le navigateur
// pour le style (0 Ko de JavaScript en plus, hormis les petits composants s'ils servent dans un îlot).
// Ce fichier n'utilise ni Node.js ni le navigateur : il sert au build, au serveur de développement
// et au simulateur des formations.
//
// Sécurité : chaque valeur est contrôlée. Pas d'url(), pas d'@import, pas d'accolade ni de point-virgule :
// un fichier .corail ne peut ni charger une ressource extérieure ni casser la feuille de style.
// Accessibilité : contour de focus automatique sur les éléments cliquables, animations coupées si
// l'appareil le demande, et alerte quand un texte est trop peu contrasté sur son fond.

import { APPARITIONS, ARRONDIS, BALISES, COULEURS, ESPACES, ETATS, MOTS, OMBRES, POLICES, SPECIAUX, TAILLES } from "./mots.js";

export interface CorailVariante { nom: string; prop: string; classe: string }
export interface CorailBloc { nom: string; composant: string; balise: string; classe: string; variantes: CorailVariante[] }
export interface CorailAvertissement { ligne: number; texte: string }
export interface CorailResultat {
  css: string;
  /** nom du bloc (ou « bloc-variante ») → nom de classe unique */
  classes: Record<string, string>;
  blocs: CorailBloc[];
  avertissements: CorailAvertissement[];
}

export class CorailErreur extends Error {
  constructor(message: string, public fichier: string, public ligne: number, public colonne = 0) {
    super(`${fichier}:${ligne} — ${message}`);
    this.name = "CorailErreur";
  }
}

interface Noeud { mot: string; args: string[]; ligne: number; enfants: Noeud[] }

const NOM = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const MESURE = /^-?(\d+\.?\d*|\.\d+)(px|rem|em|%|vw|vh|svh|dvh|ch|fr)$/;
const NOMBRE = /^-?(\d+\.?\d*|\.\d+)$/;
const HEX = /^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
// Ce qu'une valeur ne doit jamais contenir.
const INTERDIT = /url\s*\(|image-set\s*\(|expression\s*\(|javascript:|@import|[{};<>\\`]|\/\*|!important|&#/i;
// Propriétés CSS d'un seul mot acceptées telles quelles (les autres ont un tiret : line-height…).
const CSS_SIMPLES = new Set(["color", "background", "border", "margin", "padding", "display", "gap", "width", "height", "opacity", "cursor", "transform", "transition", "position", "top", "left", "right", "bottom", "inset", "overflow", "filter", "outline", "float", "clear", "order", "flex", "grid", "isolation", "resize", "visibility", "animation", "translate", "rotate", "scale", "appearance", "direction", "hyphens", "contain"]);
const CLIQUABLES = new Set(["button", "a", "input", "select", "textarea", "summary"]);
// Balises qu'un composant Corail ne peut pas être (elles exécutent ou chargent du code).
const BALISES_INTERDITES = new Set(["script", "style", "iframe", "object", "embed", "frame", "frameset", "base", "meta", "link", "template"]);

/** bouton-plein → BoutonPlein ; petit-ecran → petitEcran */
const pascal = (s: string) => s.split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("");
const camel = (s: string) => { const p = pascal(s); return p[0].toLowerCase() + p.slice(1); };

/** Petite empreinte stable (FNV-1a) : la même au build, au serveur de dev et dans le navigateur. */
export function empreinte(texte: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) { h ^= texte.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36).slice(0, 5).padStart(5, "0");
}

/** Le mot connu le plus proche (pour « mot inconnu, voulais-tu dire… ? »). */
function proche(mot: string, liste: string[]): string | null {
  let best: string | null = null, bd = 3;
  for (const c of liste) {
    const d = distance(mot, c);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Découpe une ligne en mots, sans couper "un texte entre guillemets" ni calc(100% - 2rem). */
function mots(ligne: string): string[] {
  const out: string[] = [];
  let cur = "", prof = 0, q = "";
  for (const ch of ligne) {
    if (q) { cur += ch; if (ch === q) q = ""; continue; }
    if (ch === "\"" || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === "(") prof++;
    if (ch === ")") prof = Math.max(0, prof - 1);
    if (/\s/.test(ch) && prof === 0) { if (cur) out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/** Lit le texte et construit l'arbre des blocs (indentation de 2 espaces). */
function lire(source: string, fichier: string): Noeud[] {
  const racine: Noeud = { mot: "", args: [], ligne: 0, enfants: [] };
  const pile: { niveau: number; n: Noeud }[] = [{ niveau: -1, n: racine }];
  source.split(/\r?\n/).forEach((brut, i) => {
    const ligne = i + 1;
    const sansCom = brut.replace(/(^|\s)\/\/.*$/, "$1").replace(/\s+$/, "");
    if (!sansCom.trim()) return;
    if (/^\s*\t/.test(sansCom)) throw new CorailErreur("utilise des espaces (2 par niveau), pas de tabulation", fichier, ligne);
    const esp = sansCom.length - sansCom.trimStart().length;
    if (esp % 2) throw new CorailErreur(`décalage de ${esp} espace(s) : utilise 2 espaces par niveau`, fichier, ligne);
    const niveau = esp / 2;
    if (niveau > 3) throw new CorailErreur("trop de niveaux : 4 au plus (bloc, ligne, état ou variante, état dans une variante)", fichier, ligne);
    const [mot, ...args] = mots(sansCom.trim());
    while (pile[pile.length - 1].niveau >= niveau) pile.pop();
    const parent = pile[pile.length - 1];
    if (niveau > parent.niveau + 1) throw new CorailErreur("cette ligne est trop décalée par rapport à celle du dessus", fichier, ligne);
    const n: Noeud = { mot, args, ligne, enfants: [] };
    parent.n.enfants.push(n);
    pile.push({ niveau, n });
  });
  return racine.enfants;
}

// ---------------------------------------------------------------------------------------------
// Couleurs et contraste

/** Valeur hexadécimale connue d'une couleur (pour le contraste), ou null. */
function hexDe(v: string, perso: Map<string, string>): string | null {
  if (HEX.test(v)) return v;
  return perso.get(v) ?? COULEURS[v] ?? null;
}
function luminance(hex: string): number {
  let h = hex.slice(1);
  if (h.length <= 4) h = [...h.slice(0, 3)].map((c) => c + c).join("");
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
/** Rapport de contraste WCAG entre deux couleurs (1 à 21). */
export function contraste(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

// ---------------------------------------------------------------------------------------------

interface Ctx { fichier: string; perso: Map<string, string>; avert: CorailAvertissement[]; images: Set<string> }
/** Ce qu'un bloc demande en plus de ses déclarations (règles annexes). */
interface Info { balise?: string; douceur?: boolean; ecart?: boolean; pile?: boolean; apparition?: string; defile?: boolean }
const ajouteTransform = (d: Map<string, string>, part: string) => { const t = d.get("transform"); d.set("transform", t && t !== "none" ? `${t} ${part}` : part); };

function couleur(v: string | undefined, n: Noeud, ctx: Ctx): string {
  if (!v) throw new CorailErreur(`« ${n.mot} » attend une couleur (par exemple : ${n.mot} lagon)`, ctx.fichier, n.ligne);
  if (HEX.test(v)) return v;
  if (v === "transparent" || v === "inherit" || v === "currentColor") return v;
  if (/^(rgb|rgba|hsl|hsla|oklch|oklab|color-mix)\(/.test(v)) return v;
  if (!NOM.test(v)) throw new CorailErreur(`couleur « ${v} » non reconnue : un nom du thème (lagon, corail…) ou une couleur #0E7C7B`, ctx.fichier, n.ligne);
  if (COULEURS[v]) return `var(--corail-${v}, ${COULEURS[v]})`;
  if (!ctx.perso.has(v)) ctx.avert.push({ ligne: n.ligne, texte: `la couleur « ${v} » n'est pas dans ce fichier : ajoute-la dans un bloc « couleurs » (par exemple dans app/theme.corail)` });
  return `var(--corail-${v})`;
}

function espace(args: string[], n: Noeud, ctx: Ctx): string {
  if (!args.length || args.length > 4) throw new CorailErreur(`« ${n.mot} » attend de 1 à 4 valeurs (0 à 8, ou une mesure comme 12px)`, ctx.fichier, n.ligne);
  return args.map((a) => {
    if (/^[0-8]$/.test(a)) return ESPACES[+a];
    if (MESURE.test(a) || a === "auto" || a === "0") return a;
    throw new CorailErreur(`« ${a} » : un espace va de 0 à 8 (ou une mesure comme 12px, 1rem)`, ctx.fichier, n.ligne);
  }).join(" ");
}

function mesure(v: string, n: Noeud, ctx: Ctx): string {
  if (NOMBRE.test(v)) return `${v}px`;
  if (MESURE.test(v)) return v;
  throw new CorailErreur(`« ${v} » : une mesure en px (720) ou avec son unité (40rem, 90%)`, ctx.fichier, n.ligne);
}

/** Une ligne « mot valeur » → déclarations CSS. Renvoie aussi les drapeaux utiles (douceur). */
function ligne(n: Noeud, d: Map<string, string>, ctx: Ctx, bloc: Info) {
  const v = n.args.join(" ");
  if (v.length > 200) throw new CorailErreur("valeur trop longue", ctx.fichier, n.ligne);
  if (INTERDIT.test(v)) throw new CorailErreur(`valeur refusée pour la sécurité : « ${v} » (pas d'url(), @import, accolade, point-virgule ni !important)`, ctx.fichier, n.ligne);
  const a = n.args, sans = () => { if (a.length) throw new CorailErreur(`« ${n.mot} » s'écrit seul, sans valeur`, ctx.fichier, n.ligne); };
  switch (n.mot) {
    case "fond": {
      const c = couleur(a[0], n, ctx);
      // « fond blanc 80 » : la couleur à 80 % (fond un peu transparent, pour l'effet verre).
      if (a[1]) {
        if (!/^\d{1,3}$/.test(a[1]) || +a[1] > 100) throw new CorailErreur("après la couleur, un pourcentage de 0 à 100 (fond blanc 80)", ctx.fichier, n.ligne);
        d.set("background", `color-mix(in srgb, ${c} ${a[1]}%, transparent)`);
      } else d.set("background", c);
      return;
    }
    case "degrade": {
      if (a.length < 2 || a.length > 3) throw new CorailErreur("« degrade » attend 2 ou 3 couleurs (degrade lagon nuit)", ctx.fichier, n.ligne);
      d.set("background", `linear-gradient(135deg, ${a.map((x) => couleur(x, n, ctx)).join(", ")})`);
      return;
    }
    case "apparition": {
      const k = a[0] ?? "bas";
      if (!APPARITIONS[k]) throw new CorailErreur(`apparition « ${k} » : ${Object.keys(APPARITIONS).join(", ")}`, ctx.fichier, n.ligne);
      bloc.apparition = k;
      ctx.images.add(k);
      d.set("animation", `corail-${k} .7s cubic-bezier(.2,.7,.2,1) both`);
      return;
    }
    case "monte": case "grossit": case "tourne": {
      if (!a[0] || !NOMBRE.test(a[0])) throw new CorailErreur(`« ${n.mot} » attend un nombre (${MOTS[n.mot].exemple})`, ctx.fichier, n.ligne);
      ajouteTransform(d, n.mot === "monte" ? `translateY(-${a[0]}px)` : n.mot === "grossit" ? `scale(${(1 + +a[0] / 100).toFixed(3).replace(/0+$/, "")})` : `rotate(${a[0]}deg)`);
      return;
    }
    case "collant": sans(); d.set("position", "sticky"); d.set("top", "0"); d.set("z-index", "10"); return;
    case "flou": sans(); d.set("-webkit-backdrop-filter", "blur(14px) saturate(1.4)"); d.set("backdrop-filter", "blur(14px) saturate(1.4)"); return;
    case "couvre": sans(); d.set("display", "block"); d.set("width", "100%"); d.set("height", "100%"); d.set("object-fit", "cover"); return;
    case "rogne": sans(); d.set("overflow", "hidden"); return;
    case "ratio": {
      const r = a.join("").replace(/\s/g, "");
      if (!/^\d+(\.\d+)?\/\d+(\.\d+)?$/.test(r)) throw new CorailErreur("« ratio » attend des proportions comme 16/9 ou 4/3", ctx.fichier, n.ligne);
      d.set("aspect-ratio", r.replace("/", " / "));
      return;
    }
    case "defile": sans(); d.set("display", "flex"); d.set("overflow-x", "auto"); d.set("scroll-snap-type", "x mandatory"); d.set("scrollbar-width", "thin"); if (!d.has("gap")) d.set("gap", "1rem"); bloc.defile = true; return;
    case "texte": case "couleur": d.set("color", couleur(a[0], n, ctx)); return;
    case "bord": case "bordure":
      if (a[0] === "aucun") d.set("border", "none");
      else d.set("border", `1px solid ${a[0] ? couleur(a[0], n, ctx) : `var(--corail-gris-clair, ${COULEURS["gris-clair"]})`}`);
      return;
    case "arrondi": {
      const k = a[0] ?? "moyen";
      d.set("border-radius", ARRONDIS[k] ?? (k === "aucun" ? "0" : mesure(k, n, ctx)));
      return;
    }
    case "espace": d.set("padding", espace(a, n, ctx)); return;
    case "marge": d.set("margin", espace(a, n, ctx)); return;
    case "ecart": d.set("gap", espace(a, n, ctx)); bloc.ecart = true; return;
    case "taille": {
      const k = a[0];
      if (!k) throw new CorailErreur("« taille » attend : petit, normal, grand, titre ou geant", ctx.fichier, n.ligne);
      d.set("font-size", TAILLES[k] ?? mesure(k, n, ctx));
      return;
    }
    case "gras": sans(); d.set("font-weight", "700"); return;
    case "italique": sans(); d.set("font-style", "italic"); return;
    case "majuscules": sans(); d.set("text-transform", "uppercase"); d.set("letter-spacing", ".04em"); return;
    case "centre": sans(); d.set("text-align", "center"); return;
    case "police": {
      if (!a.length) throw new CorailErreur("« police » attend : systeme, serif, mono ou le nom d'une police", ctx.fichier, n.ligne);
      const nom = v.replace(/^["']|["']$/g, "");
      if (POLICES[nom]) { d.set("font-family", POLICES[nom]); return; }
      if (!/^[A-Za-z][A-Za-z0-9 -]{0,40}$/.test(nom)) throw new CorailErreur(`nom de police « ${nom} » non accepté`, ctx.fichier, n.ligne);
      d.set("font-family", `"${nom}", ${POLICES.systeme}`);
      return;
    }
    case "largeur":
      if (a[0] === "pleine") { d.set("width", "100%"); return; }
      if (!a[0]) throw new CorailErreur("« largeur » attend une mesure (720) ou « pleine »", ctx.fichier, n.ligne);
      d.set("max-width", mesure(a[0], n, ctx)); d.set("margin-inline", "auto");
      return;
    case "hauteur":
      if (!a[0]) throw new CorailErreur("« hauteur » attend une mesure (300) ou « ecran »", ctx.fichier, n.ligne);
      d.set("min-height", a[0] === "ecran" ? "100svh" : mesure(a[0], n, ctx));
      return;
    case "ombre": {
      const k = a[0] ?? "douce";
      if (k === "aucune") { d.set("box-shadow", "none"); return; }
      if (!OMBRES[k]) throw new CorailErreur(`ombre « ${k} » : douce, forte ou aucune`, ctx.fichier, n.ligne);
      d.set("box-shadow", OMBRES[k]);
      return;
    }
    case "grille": {
      const min = a[0] ? mesure(a[0], n, ctx) : "240px";
      d.set("display", "grid");
      d.set("grid-template-columns", `repeat(auto-fit, minmax(min(${min}, 100%), 1fr))`);
      if (!d.has("gap")) d.set("gap", "1rem");
      return;
    }
    case "rangee": sans(); d.set("display", "flex"); d.set("flex-wrap", "wrap"); d.set("align-items", "center"); if (!d.has("gap")) d.set("gap", ".75rem"); return;
    case "pile": sans(); d.set("display", "flex"); d.set("flex-direction", "column"); if (!d.has("gap")) d.set("gap", ".75rem"); bloc.pile = true; return;
    case "cache": sans(); d.set("display", "none"); return;
    case "douceur": sans(); d.set("transition", "color .25s, background-color .25s, border-color .25s, box-shadow .25s, transform .3s cubic-bezier(.2,.7,.2,1), opacity .25s"); bloc.douceur = true; return;
    case "cliquable": sans(); d.set("cursor", "pointer"); return;
    case "opacite":
      if (!a[0] || !NOMBRE.test(a[0]) || +a[0] < 0 || +a[0] > 1) throw new CorailErreur("« opacite » attend un nombre de 0 à 1 (par exemple .8)", ctx.fichier, n.ligne);
      d.set("opacity", a[0]);
      return;
    case "balise": {
      const b = a[0];
      if (!b || !/^[a-z][a-z0-9]*$/.test(b)) throw new CorailErreur("« balise » attend une balise HTML (a, section, h1…)", ctx.fichier, n.ligne);
      if (BALISES_INTERDITES.has(b)) throw new CorailErreur(`la balise <${b}> n'est pas permise pour un composant Corail (sécurité)`, ctx.fichier, n.ligne);
      bloc.balise = b;
      return;
    }
  }
  // Propriété CSS écrite telle quelle : line-height 1.6, letter-spacing .02em…
  if ((/^[a-z]+(-[a-z]+)+$/.test(n.mot) || CSS_SIMPLES.has(n.mot)) && a.length) {
    d.set(n.mot, v);
    return;
  }
  const idee = proche(n.mot, [...Object.keys(MOTS), ...Object.keys(ETATS)]);
  throw new CorailErreur(`mot inconnu « ${n.mot} »${idee ? ` : voulais-tu dire « ${idee} » ?` : ""}`, ctx.fichier, n.ligne);
}

const regle = (sel: string, d: Map<string, string>) => (d.size ? `${sel}{${[...d].map(([p, v]) => `${p}:${v}`).join(";")}}` : "");

/** Vérifie le contraste texte / fond d'un ensemble de déclarations. */
function verifierContraste(nom: string, d: Map<string, string>, src: Map<string, string>, ligneNo: number, ctx: Ctx) {
  const f = src.get("fond"), t = src.get("texte");
  if (!f || !t) return;
  const hf = hexDe(f, ctx.perso), ht = hexDe(t, ctx.perso);
  if (!hf || !ht) return;
  const r = contraste(hf, ht);
  if (r < 4.5) ctx.avert.push({ ligne: ligneNo, texte: `${nom} : le texte (${t}) sur le fond (${f}) est difficile à lire — contraste ${r.toFixed(1).replace(".", ",")} pour 4,5 conseillé` });
  void d;
}

/** Compile un fichier .corail. `id` : chemin du fichier dans le projet (donne des noms de classes uniques et stables). */
export function compilerCorail(source: string, opts: { fichier: string; id?: string; couleurs?: Record<string, string> }): CorailResultat {
  const fichier = opts.fichier;
  const base = (fichier.split(/[\\/]/).pop() ?? "style").replace(/\.corail$/, "").replace(/[^A-Za-z0-9]+/g, "_") || "style";
  const h = empreinte(opts.id ?? fichier);
  // Couleurs des autres fichiers du projet (thème commun) : connues pour le contraste et sans alerte.
  const ctx: Ctx = { fichier, perso: new Map(Object.entries(opts.couleurs ?? {})), avert: [], images: new Set() };
  const arbre = lire(source, fichier);
  const css: string[] = [];
  const classes: Record<string, string> = {};
  const blocs: CorailBloc[] = [];
  const vus = new Set<string>();

  // 1. Les couleurs d'abord : elles servent au contraste de tous les blocs.
  for (const n of arbre) {
    if (n.mot !== "couleurs") continue;
    const racine = new Map<string, string>(), sombre = new Map<string, string>();
    for (const c of n.enfants) {
      if (c.mot === "sombre" && c.enfants.length) {
        for (const s of c.enfants) sombre.set(`--corail-${nomCouleur(s, ctx)}`, valCouleur(s, ctx));
        continue;
      }
      const v = valCouleur(c, ctx);
      racine.set(`--corail-${nomCouleur(c, ctx)}`, v);
      if (HEX.test(v)) ctx.perso.set(c.mot, v);
    }
    css.push(regle(":root", racine));
    if (sombre.size) css.push(`@media (prefers-color-scheme: dark){${regle(":root", sombre)}}`);
  }

  // 2. Les blocs.
  for (const n of arbre) {
    if (n.mot === "couleurs") continue;
    if (!NOM.test(n.mot)) throw new CorailErreur(`nom de bloc « ${n.mot} » : lettres minuscules sans accent, chiffres et tirets (carte-produit)`, fichier, n.ligne);
    if (n.args.length) throw new CorailErreur(`un bloc s'écrit seul sur sa ligne (« ${n.mot} »), ses réglages en dessous, décalés de 2 espaces`, fichier, n.ligne);
    if (MOTS[n.mot] || ETATS[n.mot]) throw new CorailErreur(`« ${n.mot} » est un mot de Corail : il se met à l'intérieur d'un bloc, décalé de 2 espaces`, fichier, n.ligne);
    if (vus.has(n.mot)) throw new CorailErreur(`le bloc « ${n.mot} » existe déjà plus haut dans ce fichier`, fichier, n.ligne);
    vus.add(n.mot);
    const page = n.mot === "page";
    const cls = page ? "" : `${base}_${n.mot.replace(/-/g, "_")}_${h}`;
    const sel = page ? "body" : `.${cls}`;
    const info: Info = {};
    const variantes: CorailVariante[] = [];
    let focus = false;

    const ecrire = (s: string, enfants: Noeud[], nomAff: string, ligneNo: number, dansVariante: boolean, herite: Map<string, string>) => {
      const d = new Map<string, string>(), src = new Map(herite);
      const apres: string[] = [];
      for (const c of enfants) {
        if (c.enfants.length) {
          const etat = ETATS[c.mot];
          if (etat) {
            if (c.args.length) throw new CorailErreur(`« ${c.mot} » s'écrit seul, ses réglages en dessous`, fichier, c.ligne);
            if (c.mot === "focus") focus = true;
            const dd = new Map<string, string>(), ss = new Map(src);
            for (const e of c.enfants) {
              if (e.enfants.length) throw new CorailErreur(`pas de bloc dans un état (« ${c.mot} ») : seulement des réglages`, fichier, e.ligne);
              ligne(e, dd, ctx, info);
              if (e.mot === "fond" || e.mot === "texte" || e.mot === "couleur") ss.set(e.mot === "couleur" ? "texte" : e.mot, e.args[0]);
            }
            verifierContraste(`${nomAff} (${c.mot})`, dd, ss, c.ligne, ctx);
            apres.push(etat.quand.startsWith("@") ? `${etat.quand}{${regle(s, dd)}}` : regle(`${s}${etat.quand}`, dd));
            continue;
          }
          if (page) throw new CorailErreur(`« ${c.mot} » : le bloc page n'a pas de variante (états possibles : mobile, ordi, sombre…)`, fichier, c.ligne);
          if (dansVariante) throw new CorailErreur(`« ${c.mot} » : pas de variante dans une variante (états possibles : ${Object.keys(ETATS).join(", ")})`, fichier, c.ligne);
          if (!NOM.test(c.mot) || MOTS[c.mot]) throw new CorailErreur(`« ${c.mot} » ne peut pas servir de nom de variante`, fichier, c.ligne);
          if (c.args.length) throw new CorailErreur(`une variante s'écrit seule sur sa ligne (« ${c.mot} »), ses réglages en dessous`, fichier, c.ligne);
          const vcls = `${base}_${n.mot.replace(/-/g, "_")}_${c.mot.replace(/-/g, "_")}_${h}`;
          variantes.push({ nom: c.mot, prop: camel(c.mot), classe: vcls });
          classes[`${n.mot}-${c.mot}`] = vcls;
          apres.push(ecrire(`${s}.${vcls}`, c.enfants, `${nomAff} ${c.mot}`, c.ligne, true, src));
          continue;
        }
        ligne(c, d, ctx, info);
        if (c.mot === "fond" || c.mot === "texte" || c.mot === "couleur") src.set(c.mot === "couleur" ? "texte" : c.mot, c.args[0]);
      }
      verifierContraste(nomAff, d, src, ligneNo, ctx);
      return regle(s, d) + apres.join("");
    };

    css.push(ecrire(sel, n.enfants, n.mot, n.ligne, false, new Map()));
    if (page) continue;
    const balise = info.balise ?? BALISES[n.mot] ?? "div";
    if (CLIQUABLES.has(balise) && !focus) css.push(`${sel}:focus-visible{outline:3px solid var(--corail-lagon, ${COULEURS.lagon});outline-offset:2px}`);
    // Dans une pile, c'est l'écart qui espace les éléments : leurs marges hautes et basses sont retirées
    // (sinon un titre et un paragraphe ajoutent leurs propres marges à l'écart).
    if (info.pile) css.push(`${sel}>*{margin-block:0}`);
    if (info.defile) css.push(`${sel}>*{flex:0 0 auto;scroll-snap-align:start}`);
    // Apparition : liée au défilement là où le navigateur sait le faire (elle se joue quand l'élément
    // entre à l'écran), sinon au chargement. Toujours coupée si l'appareil demande moins d'animations.
    if (info.apparition) {
      css.push(`@supports (animation-timeline: view()){${sel}{animation-timeline:view();animation-range:entry 0% cover 22%}}`);
      css.push(`@media (prefers-reduced-motion: reduce){${sel}{animation:none}}`);
    }
    if (info.douceur) css.push(`@media (prefers-reduced-motion: reduce){${sel},${sel} *{transition:none}}`);
    classes[n.mot] = cls;
    blocs.push({ nom: n.mot, composant: pascal(n.mot), balise, classe: cls, variantes });
  }
  for (const k of ctx.images) css.push(`@keyframes corail-${k}{from{${APPARITIONS[k].de}}to{opacity:1;translate:0 0;scale:1}}`);
  return { css: css.filter(Boolean).join("\n") + "\n", classes, blocs, avertissements: ctx.avert };
}

/** Couleurs déclarées dans le bloc « couleurs » d'un fichier (nom → valeur). Sans erreur : lecture rapide. */
export function couleursDe(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  let dedans = false;
  for (const l of source.split(/\r?\n/)) {
    if (/^\S/.test(l)) { dedans = l.trim() === "couleurs"; continue; }
    const m = dedans && /^ {2}([a-z][a-z0-9-]*)\s+(#[0-9a-fA-F]{3,8})\s*$/.exec(l);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

function nomCouleur(c: Noeud, ctx: Ctx): string {
  if (!NOM.test(c.mot)) throw new CorailErreur(`nom de couleur « ${c.mot} » : lettres minuscules, chiffres et tirets`, ctx.fichier, c.ligne);
  return c.mot;
}
function valCouleur(c: Noeud, ctx: Ctx): string {
  const v = c.args[0];
  if (!v || c.args.length > 1) throw new CorailErreur(`« ${c.mot} » attend une couleur : ${c.mot} #0E7C7B`, ctx.fichier, c.ligne);
  if (HEX.test(v)) return v;
  if (COULEURS[v]) return COULEURS[v];
  if (/^(rgb|hsl|oklch)\([0-9 .,%/a-z-]+\)$/.test(v)) return v;
  throw new CorailErreur(`« ${v} » : écris la couleur en #hexadécimal (#0E7C7B) ou avec un nom du thème`, ctx.fichier, c.ligne);
}

/**
 * Le module JavaScript d'un fichier .corail : les noms de classes et un composant par bloc.
 * `cssImport` : chemin du CSS à importer (build), ou null (le CSS est injecté autrement).
 */
export function moduleCorail(r: CorailResultat, cssImport: string | null, jsxImport = "@toufatech/lux/jsx-runtime"): string {
  const lignes = [
    cssImport ? `import ${JSON.stringify(cssImport)};` : "",
    `import { jsx } from ${JSON.stringify(jsxImport)};`,
    // Un composant : la balise du bloc, sa classe, les variantes demandées et les classes en plus.
    `const fab = (balise, base, vars) => function Corail(props) {`,
    `  const p = { ...(props || {}) };`,
    `  let c = base;`,
    `  for (const [prop, k] of vars) { if (p[prop] === true || p[prop] === "" || p[prop] === "true") c += " " + k; delete p[prop]; }`,
    `  const plus = p.class ?? p.className; delete p.class; delete p.className;`,
    `  if (typeof plus === "string" && plus) c += " " + plus;`,
    `  return jsx(balise, { ...p, class: c });`,
    `};`,
    `export const classes = ${JSON.stringify(r.classes)};`,
    `export default classes;`,
    ...r.blocs.map((b) => `export const ${b.composant} = fab(${JSON.stringify(b.balise)}, ${JSON.stringify(b.classe)}, ${JSON.stringify(b.variantes.map((v) => [v.prop, v.classe]))});`),
  ];
  return lignes.filter(Boolean).join("\n") + "\n";
}

/** Déclarations TypeScript : l'éditeur propose les composants et leurs variantes. */
export function typesCorail(r: CorailResultat): string {
  return [
    "// Fichier créé par LUX à partir du .corail voisin : ne pas modifier (il est refait à chaque changement).",
    `import type { Child, VNode } from "@toufatech/lux";`,
    `export declare const classes: { ${Object.keys(r.classes).map((k) => `readonly ${JSON.stringify(k)}: string;`).join(" ")} };`,
    "export default classes;",
    ...r.blocs.map((b) => {
      const v = b.variantes.map((x) => ` /** variante ${x.nom} */ ${x.prop}?: boolean;`).join("");
      return `/** <${b.balise}> stylé par le bloc « ${b.nom} » */\nexport declare function ${b.composant}(props: {${v} class?: string; children?: Child; [attr: string]: any }): VNode;`;
    }),
    "",
  ].join("\n");
}

export { APPARITIONS, ARRONDIS, BALISES, COULEURS, ESPACES, ETATS, MOTS, OMBRES, POLICES, SPECIAUX, TAILLES };
