// Réactivité par signaux (même principe que Solid ou Preact Signals).
// Un effet relit automatiquement les signaux qu'il utilise et se relance
// quand l'un d'eux change. Fonctionne côté serveur (lecture simple) et client.

import { SIGNAL, type Signal } from "./shared.js";

interface Effect {
  run(): void;
  deps: Set<Set<Effect>>;
}

let current: Effect | null = null;
let batchDepth = 0;
const pending = new Set<Effect>();

/** Crée une valeur réactive. Lire `.value` dans un effet l'y abonne. */
export function signal<T>(initial: T): Signal<T> {
  let value = initial;
  const subs = new Set<Effect>();
  return {
    [SIGNAL]: true,
    get value() {
      if (current) {
        subs.add(current);
        current.deps.add(subs);
      }
      return value;
    },
    set value(next: T) {
      if (Object.is(next, value)) return;
      value = next;
      // Copie : un effet peut se réabonner pendant qu'on parcourt la liste.
      for (const e of [...subs]) schedule(e);
    },
    peek: () => value,
  };
}

function schedule(e: Effect) {
  if (batchDepth > 0) pending.add(e);
  else e.run();
}

/** Lance `fn` tout de suite, puis à chaque changement d'un signal lu dedans.
 *  Renvoie une fonction pour arrêter l'effet. */
export function effect(fn: () => void): () => void {
  const e: Effect = {
    deps: new Set(),
    run() {
      cleanup(e);
      const prev = current;
      current = e;
      try {
        fn();
      } finally {
        current = prev;
      }
    },
  };
  e.run();
  return () => cleanup(e);
}

// Désabonne l'effet de tous ses signaux avant de le relancer.
function cleanup(e: Effect) {
  for (const subs of e.deps) subs.delete(e);
  e.deps.clear();
}

/** Valeur dérivée d'autres signaux, recalculée automatiquement. */
export function computed<T>(fn: () => T): Signal<T> {
  const s = signal<T>(undefined as T);
  effect(() => {
    s.value = fn();
  });
  return s;
}

/** Regroupe plusieurs modifications : les effets ne tournent qu'une fois à la fin. */
export function batch(fn: () => void) {
  batchDepth++;
  try {
    fn();
  } finally {
    batchDepth--;
    if (batchDepth === 0) {
      const list = [...pending];
      pending.clear();
      for (const e of list) e.run();
    }
  }
}
