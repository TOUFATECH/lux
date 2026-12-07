// Ce que l'appli importe depuis "@toufatech/lux" dans le code serveur.

export { signal, computed, effect, batch } from "./signals.js";
export { notFound, redirect } from "./navigation.js";
export { getCookies, setCookie, deleteCookie, type CookieOptions } from "./cookies.js";
export { Fragment } from "./shared.js";
export type { Signal, Child, Component, VNode } from "./shared.js";
export type { Metadata } from "./metadata.js";
export type { JSX } from "./jsx-types.js";
export type { RateLimit } from "./shared.js";

/** Props reçues par une page. */
export interface PageProps<P = Record<string, string | string[]>, A = any> {
  params: P;
  searchParams: Record<string, string>;
  /** Résultat de l'action de formulaire (après un POST sur la page). */
  actionData?: A;
}

/** Arguments reçus par `export async function action()` dans une page. */
export interface ActionArgs<P = Record<string, string | string[]>> {
  request: Request;
  formData: FormData;
  params: P;
}

/** Props reçues par un layout. */
export interface LayoutProps<P = Record<string, string | string[]>> {
  params: P;
  children?: import("./shared.js").Child;
}

/** Contexte passé aux routes API. */
export interface RouteContext<P = Record<string, string | string[]>> {
  params: P;
}
