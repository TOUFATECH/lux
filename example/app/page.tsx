// Page d'accueil : composant serveur async (il peut lire une base, appeler une API…).
import type { PageProps } from "@toufatech/lux";
import Counter from "../components/Counter";
import ContactForm from "../components/ContactForm";

export const metadata = { title: "Accueil" };

// Simule une lecture en base de données.
async function getArticles() {
  return [
    { slug: "bonjour", titre: "Bonjour LUX" },
    { slug: "signaux", titre: "Comprendre les signaux" },
  ];
}

export default async function Home({ searchParams }: PageProps) {
  const articles = await getArticles();
  return (
    <>
      <h1>Bienvenue{searchParams.nom ? `, ${searchParams.nom}` : ""} !</h1>
      <p>Cette page est rendue côté serveur. Les deux blocs ci-dessous sont des îlots interactifs.</p>

      <section class="carte">
        <h2>Compteur (îlot client)</h2>
        {/* lux-load choisit quand charger le JS : ici tout de suite */}
        <Counter start={3} lux-load="eager" />
      </section>

      <section class="carte">
        <h2>Formulaire → route API</h2>
        {/* ici quand le navigateur est au repos */}
        <ContactForm lux-load="idle" />
      </section>

      <section class="carte">
        <h2>Articles</h2>
        <ul>
          {articles.map((a) => (
            <li><a href={`/blog/${a.slug}`}>{a.titre}</a></li>
          ))}
        </ul>
      </section>
    </>
  );
}
