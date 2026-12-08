// Rendu serveur : transforme l'arbre JSX en HTML.
// Les composants peuvent être async (comme les Server Components de Next.js) :
// on attend chaque promesse avant de continuer.

import { Fragment, ISLAND, isSignal, isVNode, type Component } from "../core/shared.js";
import { safeUrl } from "../security/url.js";

/** Contexte d'un rendu : note les îlots utilisés pour charger leur JS. */
export interface RenderContext {
  islands: Set<string>;
  /** Champs cachés anti-bot à injecter dans chaque <form method="post"> (fournis par le serveur). */
  formFields?: (minDelay?: number) => string;
  /** Adresse du fichier JS (avec empreinte) d'un îlot. */
  islandSrc?: (id: string) => string;
  /** Nonce CSP de la requête : ajouté tout seul aux <script> et <style> écrits dans le JSX. */
  nonce?: string;
  /** Valeur du <select model> en cours (pour cocher la bonne <option>). */
  selectValue?: string;
}

// Props d'îlot qui ressemblent à des secrets : elles partiraient dans le HTML public.
const SECRET_PROP = /(pass(word)?|secret|token|api[-_]?key|private|service[-_]?role|credential)/i;
const warned = new Set<string>();

// Attributs qui contiennent une URL : on y bloque javascript: (voir url.ts).
const URL_ATTRS = new Set(["href", "src", "action", "formaction", "xlink:href", "poster", "cite", "data"]);

// Balises HTML sans balise fermante.
const VOID = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input",
  "link", "meta", "source", "track", "wbr",
]);

// Noms de balise et d'attribut autorisés : bloque l'injection via un nom forgé.
const SAFE_NAME = /^[a-zA-Z][a-zA-Z0-9:._-]*$/;

// Vitesse : la plupart des textes n'ont aucun caractère spécial → renvoyés tels quels.
const HTML_SPECIAL = /[&<>]/;
const ATTR_SPECIAL = /[&<>"']/;
const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Échappe le texte placé entre balises (protection XSS). */
export function escapeHtml(s: string): string {
  return HTML_SPECIAL.test(s) ? s.replace(/[&<>]/g, (c) => ENTITIES[c]) : s;
}

/** Échappe une valeur d'attribut (toujours entre guillemets doubles). */
export function escapeAttr(s: string): string {
  return ATTR_SPECIAL.test(s) ? s.replace(/[&<>"']/g, (c) => ENTITIES[c]) : s;
}

/** Convertit { fontSize: 12 } en "font-size:12px". */
function styleToString(style: Record<string, unknown>): string {
  return Object.entries(style)
    .filter(([, v]) => v != null && v !== false)
    .map(([k, v]) => {
      const prop = k.startsWith("--") ? k : k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
      const val = typeof v === "number" && v !== 0 && !k.startsWith("--") ? `${v}px` : String(v);
      return `${prop}:${val}`;
    })
    .join(";");
}

/** Lit la valeur actuelle d'un signal ou d'une fonction réactive. */
function unwrap(v: unknown): unknown {
  if (isSignal(v)) return v.value;
  return v;
}

function renderAttrs(props: Record<string, any>, type: string): string {
  let out = "";
  // Anti « tabnabbing » : un lien qui ouvre un nouvel onglet ne peut pas contrôler la page d'origine.
  if (type === "a" && unwrap(props.target) === "_blank" && props.rel == null) {
    props = { ...props, rel: "noopener noreferrer" };
  }
  for (const [rawName, rawValue] of Object.entries(props)) {
    if (rawName === "children" || rawName === "key" || rawName === "ref" || rawName === "lux-delay") continue;
    if (rawName.startsWith("on")) continue; // événements : seulement côté client
    if (rawName === "dangerouslySetInnerHTML") continue;
    // model={signal} : liaison de formulaire. Côté serveur, on écrit seulement la valeur actuelle.
    if (rawName === "model") {
      const v = unwrap(rawValue);
      const kind = String(unwrap(props.type) ?? "").toLowerCase();
      if (kind === "checkbox") out += v ? " checked" : "";
      else if (kind === "radio") out += v === unwrap(props.value) ? " checked" : "";
      else if (type !== "textarea" && type !== "select" && v != null) out += ` value="${escapeAttr(String(v))}"`;
      continue;
    }
    // srcdoc = du HTML exécuté dans une iframe : interdit (risque XSS).
    if (rawName.toLowerCase() === "srcdoc") {
      warnOnce("srcdoc", "LUX : attribut srcdoc ignoré (risque XSS). Utilise src avec une vraie page.");
      continue;
    }
    const name = rawName === "className" ? "class" : rawName === "htmlFor" ? "for" : rawName;
    if (!SAFE_NAME.test(name)) continue;
    let value = unwrap(rawValue);
    if (typeof value === "function") value = value();
    if (value == null || value === false) continue;
    if (value === true) {
      out += ` ${name}`;
      continue;
    }
    if (name === "style" && typeof value === "object") value = styleToString(value as any);
    let str = String(value);
    if (URL_ATTRS.has(name.toLowerCase())) str = safeUrl(str);
    out += ` ${name}="${escapeAttr(str)}"`;
  }
  return out;
}

type Out = string | Promise<string>;

/** Rend n'importe quel enfant JSX en chaîne HTML. */
export async function renderToString(node: unknown, ctx: RenderContext): Promise<string> {
  return render(node, ctx);
}

// Accélération LUX : le rendu reste synchrone (aucune promesse créée) tant
// qu'aucun composant n'est async. Et les composants async frères sont rendus
// EN PARALLÈLE : deux blocs qui lisent chacun la base ne s'attendent pas.
function concat(parts: Out[]): Out {
  for (const p of parts) if (typeof p !== "string") return Promise.all(parts).then((a) => a.join(""));
  return (parts as string[]).join("");
}

const then = (v: Out, f: (s: string) => Out): Out => (typeof v === "string" ? f(v) : v.then(f));

function render(node: unknown, ctx: RenderContext): Out {
  if (node == null || node === false || node === true) return "";
  if (typeof node === "string") return escapeHtml(node);
  if (typeof node === "number" || typeof node === "bigint") return String(node);
  if (node instanceof Promise) return node.then((v) => render(v, ctx));
  if (Array.isArray(node)) return concat(node.map((c) => render(c, ctx)));
  if (isSignal(node)) return render(node.value, ctx);
  if (typeof node === "function") return render((node as () => unknown)(), ctx);
  if (!isVNode(node)) return escapeHtml(String(node));

  const { type } = node;
  let props = node.props;

  if (type === Fragment) return render(props.children, ctx);

  if (typeof type === "function") {
    const island = (type as any)[ISLAND] as { id: string; component: Component } | undefined;
    if (island) return renderIsland(island.id, island.component, props, ctx);
    const out = (type as Component)(props);
    return out instanceof Promise ? out.then((v) => render(v, ctx)) : render(out, ctx);
  }

  if (typeof type !== "string" || !SAFE_NAME.test(type)) {
    throw new Error(`LUX : nom de balise invalide « ${String(type)} »`);
  }

  // <textarea model={…}> : la valeur est le contenu de la balise.
  if (type === "textarea" && props.model !== undefined) props = { ...props, children: unwrap(props.model) ?? "" };
  // <select model={…}> : l'option correspondante est sélectionnée.
  if (type === "select" && props.model !== undefined) ctx = { ...ctx, selectValue: String(unwrap(props.model) ?? "") };
  if (type === "option" && ctx.selectValue !== undefined && String(unwrap(props.value) ?? "") === ctx.selectValue) props = { ...props, selected: true };

  // <script> et <style> écrits dans le JSX reçoivent le nonce CSP automatiquement.
  let attrs = renderAttrs(props, type);
  if ((type === "script" || type === "style") && ctx.nonce && props.nonce == null) {
    attrs += ` nonce="${escapeAttr(ctx.nonce)}"`;
  }
  if (VOID.has(type)) return `<${type}${attrs}>`;

  // Contenu brut de <script>/<style> : pas d'entités HTML (elles casseraient le CSS
  // « a > b »), mais on empêche toute sortie de la balise avec « </script ».
  if ((type === "script" || type === "style") && props.dangerouslySetInnerHTML == null) {
    const raw = rawText(props.children);
    return `<${type}${attrs}>${raw.replace(/<\/(script|style)/gi, "<\\/$1").replace(/<!--/g, "<\\!--")}</${type}>`;
  }

  // HTML brut volontaire : réservé aux contenus de confiance.
  const inner: Out =
    props.dangerouslySetInnerHTML?.__html != null
      ? String(props.dangerouslySetInnerHTML.__html)
      : render(props.children, ctx);
  // LUX Shield : honeypot + jeton signé ajoutés tout seuls aux formulaires POST.
  const isPostForm = type === "form" && String(unwrap(props.method) ?? "").toLowerCase() === "post" && ctx.formFields;
  // lux-delay={0} : formulaire en un clic (bouton « Retirer »…), sans délai minimal.
  const delay = props["lux-delay"] == null ? undefined : Number(unwrap(props["lux-delay"]));
  const extra = isPostForm ? ctx.formFields!(delay) : "";
  return then(inner, (html) => `<${type}${attrs}>${extra}${html}</${type}>`);
}

// Un îlot = composant client. On le rend une première fois côté serveur (pour le
// SEO et l'affichage immédiat), puis le navigateur le rend à nouveau avec
// l'interactivité. Les props passent en JSON dans un attribut.
//
// Innovation LUX : l'attribut lux-load choisit QUAND charger le JavaScript :
//   "visible" (défaut) → quand l'îlot arrive à l'écran
//   "idle"             → quand le navigateur n'a plus rien à faire
//   "eager"            → tout de suite
//   "media:(max-width: 768px)" → seulement si la condition CSS est vraie
//   "none"             → jamais : HTML seul, zéro JavaScript
const LOAD = /^(visible|idle|eager|none|media:.{1,200})$/;

function renderIsland(id: string, component: Component, props: Record<string, any>, ctx: RenderContext): Out {
  const load = String(props["lux-load"] ?? "visible");
  if (!LOAD.test(load)) throw new Error(`LUX : lux-load="${load}" inconnu (visible, idle, eager, none, media:…)`);
  const serializable: Record<string, unknown> = {};
  const own: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (k === "lux-load") continue;
    own[k] = v;
    if (k === "children" || typeof v === "function") continue;
    serializable[k] = isSignal(v) ? v.peek() : v;
  }
  for (const k of Object.keys(serializable)) {
    if (SECRET_PROP.test(k)) {
      warnOnce(`${id}.${k}`, `LUX ⚠️ sécurité : la prop « ${k} » de l'îlot ${id} est envoyée au navigateur (visible par tous). Ne passe jamais de secret à un composant "use client".`);
    }
  }
  const out = component(own);
  const html = out instanceof Promise ? out.then((v) => render(v, ctx)) : render(out, ctx);
  if (load === "none") return html;
  ctx.islands.add(id);
  // Adresse du JS de l'îlot, avec empreinte (cache navigateur d'un an).
  const src = ctx.islandSrc?.(id) ?? `/_lux/islands/${id}.js`;
  const json = escapeAttr(JSON.stringify(serializable));
  return then(
    html,
    (h) =>
      `<lux-island data-src="${escapeAttr(src)}" data-load="${escapeAttr(load)}" data-props="${json}" style="display:contents">${h}</lux-island>`,
  );
}

/** Enveloppe un composant « use client » : appelé par le code généré au build. */
export function island<P>(id: string, component: Component<P>): Component<P> {
  const wrapper = ((props: P) => component(props as any)) as Component<P>;
  (wrapper as any)[ISLAND] = { id, component };
  return wrapper;
}

function warnOnce(key: string, message: string) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(message);
}

/** Texte brut (enfants de <script>/<style>) : chaînes et nombres seulement. */
function rawText(children: unknown): string {
  if (children == null || children === false || children === true) return "";
  if (Array.isArray(children)) return children.map(rawText).join("");
  if (isSignal(children)) return rawText(children.value);
  if (typeof children === "string" || typeof children === "number") return String(children);
  throw new Error("LUX : <script> et <style> n'acceptent que du texte.");
}
