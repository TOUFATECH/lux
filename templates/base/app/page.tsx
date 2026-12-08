// Page d'accueil (adresse « / ») : remplacez ce contenu par le vôtre.
// Nouvelle page : créez app/contact/page.tsx → adresse « /contact ».
export const metadata = { title: "Accueil" };

export default function Accueil() {
  return (
    <section class="bienvenue">
      <img src="/lux.svg" alt="Logo LUX" width={120} height={120} />
      <h1>Bienvenue sur LUX</h1>
      <p>Le framework robuste, et rapide au chargement des pages.</p>
      <p class="aide">
        Modifiez <code>app/page.tsx</code> : la page se met à jour toute seule.
      </p>
    </section>
  );
}
