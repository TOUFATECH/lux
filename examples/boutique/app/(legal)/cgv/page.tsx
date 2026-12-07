// Conditions générales de vente — MODÈLE à compléter et à faire valider (avocat / juriste).
export const metadata = { title: "Conditions générales de vente" };
export const cache = 3600;

export default function CGV() {
  return (
    <article class="legal">
      <h1>Conditions générales de vente</h1>
      <p class="a-completer">À compléter avec les informations de l'entreprise et à faire valider avant la mise en ligne.</p>
      <h2>1. Vendeur</h2>
      <p><span class="a-completer">[Dénomination]</span>, <span class="a-completer">[forme juridique]</span>, SIREN <span class="a-completer">[n°]</span>, RCS Mamoudzou, <span class="a-completer">[adresse]</span>, Mayotte.</p>
      <h2>2. Prix</h2>
      <p>Prix en euros, octroi de mer inclus. TVA non applicable (Mayotte). Frais de livraison indiqués avant le paiement, offerts dès 100 €.</p>
      <h2>3. Commande et paiement</h2>
      <p>Paiement par carte bancaire via Stripe. La commande est ferme après confirmation du paiement.</p>
      <h2>4. Livraison</h2>
      <p>Livraison dans les 17 communes de Mayotte sous <span class="a-completer">[délai]</span> jours ouvrés.</p>
      <h2>5. Droit de rétractation</h2>
      <p>14 jours à compter de la réception : voir la page <a href="/retractation">Rétractation</a>.</p>
      <h2>6. Garanties</h2>
      <p>Garantie légale de conformité (2 ans) et garantie des vices cachés.</p>
      <h2>7. Médiation</h2>
      <p>Médiateur de la consommation : <span class="a-completer">[nom et coordonnées]</span>.</p>
    </article>
  );
}
