// Aides de navigation utilisables dans les pages serveur, comme dans Next.js.
// Elles lancent une exception spéciale que le serveur LUX intercepte.

const NOT_FOUND = Symbol.for("lux.notFound");
const REDIRECT = Symbol.for("lux.redirect");

/** Arrête le rendu et affiche la page 404. */
export function notFound(): never {
  throw { [NOT_FOUND]: true };
}

/** Arrête le rendu et redirige (307 par défaut, 308 pour une redirection définitive).
 *  Sécurité : seules les adresses du site sont acceptées (pas de redirection ouverte).
 *  Pour un autre site, il faut le dire explicitement : redirect(url, 307, { external: true }). */
export function redirect(
  url: string,
  status: 301 | 302 | 303 | 307 | 308 = 307,
  options: { external?: boolean } = {},
): never {
  throw { [REDIRECT]: { url, status, external: options.external === true } };
}

export const isNotFound = (e: unknown) => typeof e === "object" && e !== null && NOT_FOUND in e;
export const getRedirect = (e: unknown): { url: string; status: number; external: boolean } | null =>
  typeof e === "object" && e !== null && REDIRECT in e ? (e as any)[REDIRECT] : null;

/** Vrai si l'URL reste sur le site (chemin relatif « /… » mais pas « //… »). */
export function isLocalUrl(url: string): boolean {
  return /^\/(?![\/\\])/.test(url) && !/[\u0000-\u001f]/.test(url);
}
