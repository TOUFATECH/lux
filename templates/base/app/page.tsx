// Page d'accueil : adresse « / ». Remplacez ce contenu par le vôtre.
// Nouvelle page : créez app/contact/page.tsx → adresse « /contact ».
export const metadata = { title: "Accueil" };

export default async function Accueil() {
  return (
    <>
      <h1>{{titre}}</h1>
      <p>Votre projet LUX est prêt. Modifiez <code>app/page.tsx</code> : la page se met à jour toute seule.</p>
    </>
  );
}
