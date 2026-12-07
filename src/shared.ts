// Marqueurs partagés entre le serveur, le client et le code compilé de l'appli.
// On utilise Symbol.for() : le symbole est global au processus, donc deux copies
// du runtime (une par fichier compilé) se reconnaissent entre elles.

/** Marque un nœud virtuel créé par le JSX. */
export const VNODE = Symbol.for("lux.vnode");
/** Marque un signal (valeur réactive). */
export const SIGNAL = Symbol.for("lux.signal");
/** Marque un composant client (« îlot ») enveloppé côté serveur. */
export const ISLAND = Symbol.for("lux.island");

/** Le Fragment JSX : <>...</> */
export const Fragment = Symbol.for("lux.fragment");

export type Child =
  | VNode
  | string
  | number
  | boolean
  | null
  | undefined
  | Signal<unknown>
  | (() => unknown)
  | Promise<unknown>
  | Child[];

export interface VNode {
  [VNODE]: true;
  type: string | symbol | Component<any>;
  props: Record<string, any>;
  key?: unknown;
}

export type Component<P = Record<string, unknown>> = (
  props: P & { children?: Child },
) => Child | Promise<Child>;

export interface Signal<T> {
  [SIGNAL]: true;
  value: T;
  peek(): T;
}

/** Vrai si la valeur est un nœud JSX. */
export const isVNode = (v: unknown): v is VNode =>
  typeof v === "object" && v !== null && (v as any)[VNODE] === true;

/** Vrai si la valeur est un signal. */
export const isSignal = (v: unknown): v is Signal<unknown> =>
  typeof v === "object" && v !== null && (v as any)[SIGNAL] === true;

/** Fabrique de nœud utilisée par les deux runtimes JSX (serveur et client). */
export function createVNode(type: VNode["type"], props: Record<string, any>, key?: unknown): VNode {
  return { [VNODE]: true, type, props: props ?? {}, key };
}

/** Limite de requêtes : export const rateLimit = { max: 10, window: 60 } */
export interface RateLimit {
  /** Nombre maximum de requêtes… */
  max: number;
  /** …par fenêtre de N secondes. */
  window: number;
}
