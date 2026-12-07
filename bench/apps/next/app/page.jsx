import Counter from "../components/Counter";
export const metadata = { title: "Accueil" };
export const dynamic = "force-dynamic";
async function getArticles() { return [{ slug: "bonjour", titre: "Bonjour LUX" }, { slug: "signaux", titre: "Comprendre les signaux" }]; }
export default async function Home({ searchParams }) {
  const sp = await searchParams; const articles = await getArticles();
  return (<>
    <h1>Bienvenue{sp.nom ? `, ${sp.nom}` : ""} !</h1>
    <p>Cette page est rendue côté serveur.</p>
    <section className="carte"><h2>Compteur</h2><Counter start={3} /></section>
    <section className="carte"><h2>Articles</h2><ul>{articles.map((a) => <li key={a.slug}><a href={`/blog/${a.slug}`}>{a.titre}</a></li>)}</ul></section>
  </>);
}
