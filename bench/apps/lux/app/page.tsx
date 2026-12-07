import Counter from "../components/Counter";
export const metadata = { title: "Accueil" };
async function getArticles() { return [{ slug: "bonjour", titre: "Bonjour LUX" }, { slug: "signaux", titre: "Comprendre les signaux" }]; }
export default async function Home({ searchParams }: any) {
  const articles = await getArticles();
  return (<>
    <h1>Bienvenue{searchParams.nom ? `, ${searchParams.nom}` : ""} !</h1>
    <p>Cette page est rendue côté serveur.</p>
    <section class="carte"><h2>Compteur</h2><Counter start={3} lux-load="eager" /></section>
    <section class="carte"><h2>Articles</h2><ul>{articles.map((a) => <li><a href={`/blog/${a.slug}`}>{a.titre}</a></li>)}</ul></section>
  </>);
}
