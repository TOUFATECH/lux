// Prix : toujours en centimes (entiers) pour éviter les erreurs d'arrondi.
// Mayotte : pas de TVA (mention à faire confirmer par ton comptable). L'octroi de
// mer est déjà inclus dans le prix de vente affiché.
// Ce fichier n'a rien de secret : utilisable côté serveur et dans les îlots.

export const DEVISE = "EUR";

const FORMAT = new Intl.NumberFormat("fr-FR", { style: "currency", currency: DEVISE });

/** 129900 → « 1 299,00 € ». L'espace fine (U+202F) d'Intl est presque invisible dans
 *  beaucoup de polices : on la remplace par une espace insécable normale. */
export function formatPrix(centimes: number): string {
  return FORMAT.format(centimes / 100).replace(/\u202f/g, "\u00a0");
}

export const MENTION_TVA = "TVA non applicable (Mayotte)";

/** Frais de livraison (centimes) : offerts dès 100 €. */
export function fraisLivraison(sousTotal: number): number {
  return sousTotal >= 10_000 || sousTotal === 0 ? 0 : 990;
}
