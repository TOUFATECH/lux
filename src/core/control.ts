// Outils d'affichage réactif, utilisables côté serveur et dans les îlots.
//
//   <For each={produits} key={(p) => p.id}>{(p) => <li>{p.nom}</li>}</For>
//     → liste rapide : seuls les éléments ajoutés, retirés ou déplacés changent
//       (le reste garde son état : champ en cours de saisie, animation…).
//   <Show when={() => panier.value.length > 0} fallback={<p>Panier vide</p>}>…</Show>
//     → affiche ou masque selon une condition qui change.
//
// Côté serveur, ils produisent simplement le HTML correspondant.

import { isSignal, type Child, type Signal, type VNode } from "./shared.js";

type Source<T> = T | Signal<T> | (() => T);

/** Lit la valeur actuelle (valeur simple, signal ou fonction). */
export function read<T>(v: Source<T>): T {
  if (isSignal(v)) return (v as Signal<T>).value;
  return typeof v === "function" ? (v as () => T)() : v;
}

export interface ForProps<T> {
  each: Source<T[] | readonly T[]>;
  /** Identifiant stable de chaque élément (défaut : l'élément lui-même). Indispensable si les
   *  éléments sont recréés (ex. lus depuis une API) : sinon tout serait redessiné. */
  key?: (item: T, index: number) => unknown;
  children: (item: T, index: number) => Child;
  /** Affiché quand la liste est vide */
  fallback?: Child;
}

export function For<T>(props: ForProps<T>): Child {
  // Serveur (et premier rendu sans îlot) : simple boucle. Le client a son propre rendu (client/dom.ts).
  return () => {
    const list = read(props.each) ?? [];
    return list.length === 0 ? (props.fallback ?? null) : list.map((item, i) => props.children(item, i));
  };
}
(For as any).__luxFor = true;

export interface ShowProps<T> {
  when: Source<T>;
  fallback?: Child;
  children?: Child | ((value: NonNullable<T>) => Child);
}

export function Show<T>(props: ShowProps<T>): Child {
  return () => {
    const v = read(props.when);
    if (!v) return props.fallback ?? null;
    return typeof props.children === "function" ? (props.children as (v: NonNullable<T>) => Child)(v as NonNullable<T>) : props.children;
  };
}

export type { VNode };
