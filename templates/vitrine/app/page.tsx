// Accueil : 0 Ko de JavaScript envoyé (aucun composant interactif sur cette page).
// export const cache = 3600 : la page est gardée en mémoire 1 h → réponse instantanée.
import { SERVICES } from "../lib/services";

export const metadata = { title: "Accueil" };
export const cache = 3600;

export default async function Accueil() {
  return (
    <>
      <section class="hero">
        <h1>{{titre}}</h1>
        <p>Une phrase claire qui dit ce que tu fais et pour qui.</p>
        <p><a class="bouton" href="/contact">Demander un devis</a></p>
      </section>
      <section aria-labelledby="titre-services">
        <h2 id="titre-services">Nos services</h2>
        <ul class="grille">
          {SERVICES.map((s) => (
            <li class="carte"><h3>{s.titre}</h3><p>{s.texte}</p></li>
          ))}
        </ul>
      </section>
    </>
  );
}
