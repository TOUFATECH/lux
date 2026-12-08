export const metadata = { title: "Droit de rétractation" };
export const cache = 3600;

export default function Retractation() {
  return (
    <article class="legal">
      <h1>Droit de rétractation</h1>
      <p>Tu disposes de <strong>14 jours</strong> à compter de la réception de ta commande pour changer d'avis, sans avoir à te justifier.</p>
      <p>Pour l'exercer, préviens-nous par e-mail à <span class="a-completer">[adresse e-mail]</span> en indiquant ton numéro de commande. Le produit doit être renvoyé dans les 14 jours suivants, complet et dans son état d'origine.</p>
      <p>Le remboursement intervient dans les 14 jours suivant ta demande, par le même moyen de paiement.</p>
    </article>
  );
}
