// Page d'accueil (URL « / »). Composant serveur : il peut lire une base, appeler une API…
// Pour une nouvelle page : crée app/contact/page.tsx → URL « /contact ».
import Compteur from "../components/Compteur";

export const metadata = { title: "Accueil" };

export default async function Accueil() {
  return (
    <>
      <h1>{{titre}}</h1>
      <p>Modifie <code>app/page.tsx</code> : la page se recharge toute seule.</p>
      {/* Îlot interactif : son JavaScript n'est chargé que lorsqu'il devient visible. */}
      <Compteur depart={0} />
    </>
  );
}
