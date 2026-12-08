// Types JSX pour l'éditeur (autocomplétion et vérification TypeScript).
// Volontairement souples dans ce prototype : toutes les balises HTML acceptent
// n'importe quel attribut, mais les composants sont vérifiés normalement.

import type { Child, VNode } from "./shared.js";

export namespace JSX {
  export type Element = VNode;
  export interface ElementChildrenAttribute {
    children: {};
  }
  export interface IntrinsicAttributes {
    key?: string | number;
  }
  /** model={signal} sur <input>, <textarea>, <select> : valeur synchronisée dans les deux sens. */
  export interface IntrinsicElements {
    [tag: string]: { children?: Child; [attr: string]: any };
  }
}
