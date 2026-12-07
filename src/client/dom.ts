// Rendu côté navigateur : transforme l'arbre JSX en vrais éléments DOM.
// Pas de DOM virtuel ni de « diff » : seuls les morceaux liés à un signal
// sont mis à jour quand ce signal change (comme SolidJS).

import { Fragment, isSignal, isVNode, type Component } from "../core/shared.js";
import { effect } from "../core/signals.js";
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
