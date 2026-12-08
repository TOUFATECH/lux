// Rendu côté navigateur : transforme l'arbre JSX en vrais éléments DOM.
// Pas de DOM virtuel ni de « diff » : seuls les morceaux liés à un signal
// sont mis à jour quand ce signal change (comme SolidJS).

import { Fragment, isSignal, isVNode, type Component } from "../core/shared.js";
import { effect } from "../core/signals.js";
import { read } from "../core/control.js";
import { safeUrl } from "../security/url.js";

const URL_ATTRS = new Set(["href", "src", "action", "formaction", "xlink:href", "poster", "cite", "data"]);

const SVG_NS = "http://www.w3.org/2000/svg";

/** Construit les nœuds DOM d'un enfant JSX. */
export function toDom(node: unknown, svg = false): Node {
  if (node == null || node === false || node === true) return document.createTextNode("");
  if (typeof node === "string" || typeof node === "number") return document.createTextNode(String(node));
  if (node instanceof Node) return node;
  if (Array.isArray(node)) {
    const frag = document.createDocumentFragment();
    for (const c of node) frag.appendChild(toDom(c, svg));
    return frag;
  }
  if (isSignal(node) || typeof node === "function") return reactiveRegion(node, svg);
  if (!isVNode(node)) return document.createTextNode(String(node));

  const { type, props } = node;
  if (type === Fragment) return toDom(props.children, svg);
  // <For> : liste à clés, mise à jour au plus juste.
  if (typeof type === "function" && (type as any).__luxFor) return keyedList(props as any, svg);
  if (typeof type === "function") {
    const out = (type as Component)(props);
    if (out instanceof Promise) {
      throw new Error("LUX : un composant client ne peut pas être async (seuls les composants serveur le peuvent).");
    }
    return toDom(out, svg);
  }

  const tag = type as string;
  const isSvg = svg || tag === "svg";
  const el = isSvg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name === "children" || name === "key" || name === "lux-delay" || name.toLowerCase() === "srcdoc") continue; // srcdoc : risque XSS
    setProp(el, name, value);
  }
  // Anti « tabnabbing » pour les liens qui ouvrent un nouvel onglet.
  if (tag === "a" && props.target === "_blank" && props.rel == null) el.setAttribute("rel", "noopener noreferrer");
  if (props.children != null) el.appendChild(toDom(props.children, isSvg && tag !== "foreignObject"));
  return el;
}

// Zone du DOM délimitée par deux commentaires, réécrite à chaque changement.
function reactiveRegion(source: unknown, svg: boolean): Node {
  const start = document.createComment("");
  const end = document.createComment("");
  const frag = document.createDocumentFragment();
  frag.append(start, end);
  let text: Text | null = null;

  effect(() => {
    const value = isSignal(source) ? source.value : (source as () => unknown)();
    const parent = end.parentNode;
    // Cas le plus fréquent : du texte. On modifie juste le nœud texte existant.
    if (typeof value === "string" || typeof value === "number") {
      if (text && text.parentNode === parent) {
        text.data = String(value);
        return;
      }
    }
    // Sinon on vide la zone et on remet le nouveau contenu.
    if (parent) {
      while (start.nextSibling && start.nextSibling !== end) parent.removeChild(start.nextSibling);
    }
    const dom = toDom(value, svg);
    text = dom instanceof Text ? dom : null;
    (parent ?? frag).insertBefore(dom, end);
  });
  return frag;
}

// Liste à clés : chaque élément garde ses nœuds DOM tant que sa clé existe.
// Seuls les éléments nouveaux sont créés, les retirés supprimés, les déplacés déplacés.
function keyedList(props: { each: unknown; key?: (item: unknown, i: number) => unknown; children: (item: unknown, i: number) => unknown; fallback?: unknown }, svg: boolean): Node {
  const start = document.createComment("for");
  const end = document.createComment("/for");
  const frag = document.createDocumentFragment();
  frag.append(start, end);
  let rows = new Map<unknown, Node[]>();
  let empty: Node[] = [];

  effect(() => {
    const list = (read(props.each as any) as unknown[]) ?? [];
    const parent = (end.parentNode ?? frag) as Node;
    const next = new Map<unknown, Node[]>();
    for (const n of empty) n.parentNode?.removeChild(n);
    empty = [];
    list.forEach((item, i) => {
      let k = props.key ? props.key(item, i) : item;
      if (next.has(k)) k = `${String(k)}#${i}`; // clé en double : on évite d'écraser une ligne
      const old = rows.get(k);
      if (old) {
        next.set(k, old);
        rows.delete(k);
      } else {
        const dom = toDom(props.children(item, i), svg);
        next.set(k, dom instanceof DocumentFragment ? [...dom.childNodes] : [dom]);
      }
    });
    // Lignes disparues
    for (const nodes of rows.values()) for (const n of nodes) n.parentNode?.removeChild(n);
    // Remise en ordre. La ligne qui contient le champ actif ne bouge JAMAIS (un élément
    // déplacé perd le focus) : les autres lignes se placent autour d'elle.
    const rowsInOrder = [...next.values()];
    const active = document.activeElement;
    const pivot = active ? rowsInOrder.findIndex((nodes) => nodes.some((n) => n === active || n.contains(active))) : -1;
    if (pivot >= 0) {
      const anchor = rowsInOrder[pivot];
      for (let i = 0; i < pivot; i++) for (const n of rowsInOrder[i]) parent.insertBefore(n, anchor[0]);
      let ref: Node = anchor[anchor.length - 1];
      for (let i = pivot + 1; i < rowsInOrder.length; i++) {
        for (const n of rowsInOrder[i]) {
          parent.insertBefore(n, ref.nextSibling);
          ref = n;
        }
      }
    } else {
      // Sans focus : on ne déplace que ce qui n'est pas déjà à sa place.
      let cursor: Node | null = start.nextSibling;
      for (const nodes of rowsInOrder) {
        if (nodes[0] === cursor) {
          cursor = nodes[nodes.length - 1].nextSibling;
          continue;
        }
        for (const n of nodes) parent.insertBefore(n, cursor ?? end);
      }
    }
    if (list.length === 0 && props.fallback != null) {
      const fb = toDom(props.fallback, svg);
      empty = fb instanceof DocumentFragment ? [...fb.childNodes] : [fb];
      for (const n of empty) parent.insertBefore(n, end);
    }
    rows = next;
  });
  return frag;
}

// model={signal} : le champ et la valeur restent synchronisés dans les deux sens.
function bindModel(el: Element, sig: { value: unknown }) {
  const input = el as HTMLInputElement;
  const kind = (input.type ?? "").toLowerCase();
  if (kind === "checkbox") {
    effect(() => void (input.checked = Boolean(sig.value)));
    input.addEventListener("change", () => (sig.value = input.checked));
  } else if (kind === "radio") {
    effect(() => void (input.checked = sig.value === input.value));
    input.addEventListener("change", () => input.checked && (sig.value = input.value));
  } else {
    const numeric = kind === "number" || kind === "range";
    // Les <option> sont ajoutées après : on attend la fin du rendu pour un <select>.
    const apply = () => {
      const v = sig.value == null ? "" : String(sig.value);
      if (input.value !== v) input.value = v;
    };
    effect(() => (el.tagName === "SELECT" ? queueMicrotask(apply) : apply()));
    input.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
      sig.value = numeric ? (input.value === "" ? null : Number(input.value)) : input.value;
    });
  }
}

function applyProp(el: Element, name: string, value: unknown) {
  if (name === "className") name = "class";
  if (name === "htmlFor") name = "for";
  if (name === "style" && value && typeof value === "object") {
    const style = (el as HTMLElement).style;
    style.cssText = "";
    for (const [k, v] of Object.entries(value)) {
      if (v == null || v === false) continue;
      if (k.startsWith("--")) style.setProperty(k, String(v));
      else (style as any)[k] = typeof v === "number" && v !== 0 ? `${v}px` : String(v);
    }
    return;
  }
  // Propriétés de formulaire : on passe par la propriété, pas l'attribut.
  if (name === "value" || name === "checked" || name === "selected") {
    (el as any)[name] = value;
    return;
  }
  if (value == null || value === false) el.removeAttribute(name);
  else {
    let str = value === true ? "" : String(value);
    if (URL_ATTRS.has(name.toLowerCase())) str = safeUrl(str); // bloque javascript:
    el.setAttribute(name, str);
  }
}

function setProp(el: Element, name: string, value: unknown) {
  if (name === "model") {
    if (isSignal(value)) bindModel(el, value);
    else applyProp(el, "value", value);
    return;
  }
  if (name === "ref") {
    if (typeof value === "function") value(el);
    else if (isSignal(value)) value.value = el;
    return;
  }
  // innerHTML / outerHTML interdits via les props : risque XSS.
  if (name === "innerHTML" || name === "outerHTML" || name === "dangerouslySetInnerHTML") {
    throw new Error("LUX : innerHTML est interdit dans un îlot (risque XSS). Utilise du JSX.");
  }
  if (name.startsWith("on") && typeof value === "function") {
    el.addEventListener(name.slice(2).toLowerCase(), value as EventListener);
    return;
  }
  // Valeur réactive : l'attribut suit le signal.
  if (isSignal(value) || typeof value === "function") {
    effect(() => applyProp(el, name, isSignal(value) ? value.value : (value as () => unknown)()));
    return;
  }
  applyProp(el, name, value);
}
