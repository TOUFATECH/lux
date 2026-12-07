// Runtime JSX côté serveur (mode « automatic » d'esbuild / TypeScript).
// Le JSX ne produit que des objets ; c'est render.ts qui les transforme en HTML.

import { createVNode, Fragment, type VNode } from "./shared.js";

export { Fragment };

export function jsx(type: VNode["type"], props: Record<string, any>, key?: unknown): VNode {
  return createVNode(type, props, key);
}
export const jsxs = jsx;
export const jsxDEV = jsx;

export type { JSX } from "./jsx-types.js";
