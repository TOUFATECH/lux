// Page dynamique : /blog/:slug. Métadonnées calculées selon l'article.
import { notFound, type PageProps } from "@toufatech/lux";

const ARTICLES: Record<string, { titre: string; texte: string }> = {
  bonjour: { titre: "Bonjour LUX", texte: "Premier article servi par LUX." },
  signaux: { titre: "Comprendre les signaux", texte: "Un signal se met à jour tout seul dans le DOM." },
};

// Liste des articles pour le sitemap.xml automatique.
export function generateStaticParams() {
  return Object.keys(ARTICLES).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<{ slug: string }>) {
  const a = ARTICLES[params.slug];
  return { title: a?.titre ?? "Article introuvable", description: a?.texte };
}

export default function Article({ params }: PageProps<{ slug: string }>) {
  const article = ARTICLES[params.slug];
  if (!article) notFound();
  return (
    <article>
      <h1>{article.titre}</h1>
      <p>{article.texte}</p>
      <p><a href="/">← Retour</a></p>
    </article>
  );
}
