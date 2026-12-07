// API publique : ce que l'appli importe depuis "@toufatech/lux" (code serveur).
// Côté navigateur ("use client"), c'est client/index.ts qui est utilisé.

// Réglages (lux.config.ts)
export { defineConfig, type LuxConfig } from "./config/types.js";
// Réactivité

export { signal, computed, effect, batch } from "./core/signals.js";
// Navigation et cookies
export { notFound, redirect } from "./router/navigation.js";
export { getCookies, setCookie, deleteCookie, type CookieOptions } from "./server/cookies.js";
// JSX et types
export { Fragment } from "./core/shared.js";
export type { Signal, Child, Component, VNode } from "./core/shared.js";
export type { Metadata } from "./render/metadata.js";
export type { JSX } from "./core/jsx-types.js";
export type { Limit as RateLimit } from "./config/types.js";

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
  children?: import("./core/shared.js").Child;
}

/** Contexte passé aux routes API. */
export interface RouteContext<P = Record<string, string | string[]>> {
  params: P;
}
