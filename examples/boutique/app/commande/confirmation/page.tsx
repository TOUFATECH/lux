// Étape 4 : confirmation. Le statut vient du serveur (webhook Stripe), pas de l'URL.
import type { PageProps } from "@toufatech/lux";
import { idPanier } from "../../../lib/panier.server";
import { trouverCommande } from "../../../lib/commandes.server";
import { formatPrix } from "../../../lib/prix";

export const metadata = { title: "Confirmation", robots: "noindex" };

export default async function Confirmation({ request, searchParams }: PageProps) {
  const id = idPanier(request);
  const cmd = trouverCommande(String(searchParams.id ?? ""));
  // Seul le client qui a passé la commande peut la voir (même panier).
  if (!cmd || cmd.panierId !== id) return <p class="erreur">Commande introuvable.</p>;
  if (cmd.statut !== "payee") {
    return <p class="info">Paiement en cours de vérification… <a href={`/commande/confirmation?id=${cmd.id}`}>Actualiser</a></p>;
  }
  return (
    <>
      <h1>Merci {cmd.adresse!.nom} !</h1>
      <p class="info" data-testid="confirmation">Commande <strong>{cmd.id}</strong> payée : {formatPrix(cmd.panier.total)}.</p>
      <p>Un e-mail de confirmation part à {cmd.adresse!.email}. Livraison à {cmd.adresse!.commune}.</p>
      <p><a class="bouton" href="/">Retour à la boutique</a></p>
    </>
  );
}
