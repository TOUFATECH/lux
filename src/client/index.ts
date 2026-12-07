// Ce que l'appli importe depuis "@toufatech/lux" dans un composant "use client".
// Pas de notFound/redirect ici : ils n'ont de sens que pendant le rendu serveur.

export { signal, computed, effect, batch } from "../core/signals.js";
export { Fragment } from "../core/shared.js";
export { Image, type ImageProps } from "../render/image.js";
export type { Signal, Child, Component, VNode } from "../core/shared.js";

export function notFound(): never {
  throw new Error("LUX : notFound() s'utilise seulement côté serveur.");
}
export function redirect(url: string): never {
  location.assign(url);
  throw new Error("redirection");
}
