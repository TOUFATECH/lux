// Mentions légales (obligatoires en France) : remplace les champs entre crochets.
export const metadata = { title: "Mentions légales", robots: "noindex" };
export const cache = 86400;

export default function MentionsLegales() {
  return (
    <>
      <h1>Mentions légales</h1>
      <h2>Éditeur</h2>
      <p>[Dénomination] — [forme juridique] au capital de [montant] — SIREN [numéro] — RCS [ville]<br />
        [Adresse] — [téléphone] — [e-mail]<br />Directeur de la publication : [nom]</p>
      <h2>Hébergeur</h2>
      <p>[Nom de l'hébergeur] — [adresse] — [téléphone]</p>
      <h2>Données personnelles</h2>
      <p>Les messages envoyés par le formulaire de contact servent uniquement à te répondre et sont supprimés après [durée].
        Tu peux demander leur suppression à [e-mail].</p>
    </>
  );
}
