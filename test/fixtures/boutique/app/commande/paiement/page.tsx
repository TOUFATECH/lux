// Étape 3 : récapitulatif puis paiement Stripe (ou paiement simulé en mode démo).
import { redirect, type ActionArgs, type PageProps } from "@toufatech/lux";
import { idPanier, vider } from "../../../lib/panier.server";
import { commandeEnCours, marquerPayee } from "../../../lib/commandes.server";
import { creerPaiement, modeDemo } from "../../../lib/paiement.server";
import { formatPrix, MENTION_TVA } from "../../../lib/prix";

export const metadata = { title: "Paiement", robots: "noindex" };
export const rateLimit = { max: 10, window: 60 }; // anti-fraude
// Le formulaire redirige vers la page de paiement Stripe : on l'autorise dans la CSP.
export const csp = { "form-action": "'self' https://checkout.stripe.com" };

export async function action({ request }: ActionArgs) {
  const id = idPanier(request);
  const cmd = id ? commandeEnCours(id) : undefined;
  if (!cmd) return new Response(null, { status: 303, headers: { Location: "/panier" } });
  if (modeDemo()) {
    // Mode démo : paiement simulé (en vrai, c'est le webhook Stripe qui valide).
    marquerPayee(cmd.id);
    vider(cmd.panierId);
    return new Response(null, { status: 303, headers: { Location: `/commande/confirmation?id=${cmd.id}` } });
  }
  const site = process.env.LUX_SITE_URL ?? new URL(request.url).origin;
  let url: string;
  try {
    url = await creerPaiement(cmd, site);
  } catch (e) {
    console.error("[boutique] Stripe :", e);
    return { erreur: "Le paiement est momentanément indisponible. Réessaie dans quelques minutes." };
  }
  redirect(url, 303, { external: true }); // vers la page Stripe : redirection externe voulue
}

export default async function Paiement({ request, actionData }: PageProps<{}, { erreur?: string }>) {
  const id = idPanier(request);
  const cmd = id ? commandeEnCours(id) : undefined;
  if (!cmd) redirect("/commande/livraison");
  const { panier, adresse } = cmd;
  return (
    <>
      <h1>Paiement</h1>
      {actionData?.erreur && <p class="erreur" role="alert">{actionData.erreur}</p>}
      {modeDemo() && <p class="info">Mode démo : aucun vrai paiement (ajoute STRIPE_SECRET_KEY dans .env pour Stripe).</p>}
      <h2>Livraison</h2>
      <p>{adresse!.nom}<br />{adresse!.adresse}, {adresse!.commune}<br />{adresse!.telephone} · {adresse!.email}</p>
      <p><a href="/commande/livraison">Modifier</a></p>
      <h2>Récapitulatif</h2>
      <ul>{panier.lignes.map((l) => <li>{l.quantite} × {l.produit.nom} — {formatPrix(l.total)}</li>)}</ul>
      <div class="totaux">
        <p><span>Livraison</span><span>{panier.livraison ? formatPrix(panier.livraison) : "Offerte"}</span></p>
        <p class="total"><span>Total</span><span data-testid="total">{formatPrix(panier.total)}</span></p>
        <p style="font-size:.85rem;color:var(--gris)">{MENTION_TVA}</p>
        <form method="post">
          <p class="mention">En payant, tu acceptes nos <a href="/cgv">CGV</a> et reconnais ton <a href="/retractation">droit de rétractation de 14 jours</a>.</p>
          <button type="submit" style="width:100%">Payer {formatPrix(panier.total)}</button>
        </form>
      </div>
    </>
  );
}
