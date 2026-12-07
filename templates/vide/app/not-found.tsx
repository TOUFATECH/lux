// Page affichée pour une adresse inconnue (erreur 404).
export const metadata = { title: "Page introuvable" };

export default function Introuvable() {
  return (
    <>
      <h1>Page introuvable</h1>
      <p><a href="/">Retour à l'accueil</a></p>
    </>
  );
}
