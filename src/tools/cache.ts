// Vider le cache des pages après une modification (nouveau produit, article corrigé…).
//
//   import { revalidateTag, revalidatePath } from "@toufatech/lux/cache";
//
//   // Page : export const cache = { ttl: 3600, tags: ["produits"] };
//   export async function action({ formData }) {
//     await enregistrerProduit(formData);
//     revalidateTag("produits");          // toutes les pages « produits » seront recalculées
//     revalidatePath("/");                // et la page d'accueil
//   }
//
// Note : sur Vercel et Cloudflare, chaque instance a son propre cache en mémoire ;
// une instance que la modification n'a pas touchée garde sa copie jusqu'à la fin du ttl.

import { invalidateAll, invalidatePath, invalidateTag } from "../server/page-cache.js";

/** Vide toutes les pages portant cette étiquette. Renvoie le nombre de pages vidées. */
export const revalidateTag = (tag: string): number => invalidateTag(tag);

/** Vide une adresse ("/produits") ou un dossier entier ("/blog/*"). */
export const revalidatePath = (path: string): number => invalidatePath(path);

/** Vide tout le cache des pages. */
export const revalidateAll = (): void => invalidateAll();
