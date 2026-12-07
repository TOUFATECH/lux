// Prix : toujours en centimes (entiers) pour éviter les erreurs d'arrondi.
// Mayotte : pas de TVA (mention à faire confirmer par ton comptable). L'octroi de
// mer est déjà inclus dans le prix de vente affiché.
// Ce fichier n'a rien de secret : utilisable côté serveur et dans les îlots.

export const DEVISE = "EUR";

/** 129900 → « 1 299,00 € » */
export function formatPrix(centimes: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: DEVISE }).format(centimes / 100);
}

export const MENTION_TVA = "TVA non applicable (Mayotte)";

/** Frais de livraison (centimes) : offerts dès 100 €. */
export function fraisLivraison(sousTotal: number): number {
  return sousTotal >= 10_000 || sousTotal === 0 ? 0 : 990;
}
