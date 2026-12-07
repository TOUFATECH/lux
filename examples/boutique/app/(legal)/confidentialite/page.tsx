export const metadata = { title: "Confidentialité" };
export const cache = 3600;

export default function Confidentialite() {
  return (
    <article class="legal">
      <h1>Confidentialité et cookies</h1>
      <h2>Données collectées</h2>
      <p>Nom, e-mail, téléphone et adresse, uniquement pour traiter et livrer ta commande. Conservées <span class="a-completer">[durée]</span>.</p>
      <h2>Paiement</h2>
      <p>Les données bancaires sont traitées par Stripe ; elles ne passent jamais par nos serveurs.</p>
      <h2>Cookies</h2>
      <p>Un seul cookie, « panier », strictement nécessaire au fonctionnement du panier (identifiant aléatoire, 30 jours). Aucun cookie publicitaire ni de mesure d'audience : pas de bandeau de consentement nécessaire.</p>
      <h2>Tes droits</h2>
      <p>Accès, rectification, effacement : <span class="a-completer">[adresse e-mail]</span>. Réclamation possible auprès de la CNIL.</p>
    </article>
  );
}
