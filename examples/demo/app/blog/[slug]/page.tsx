// Page dynamique : /blog/:slug. Métadonnées calculées selon l'article.
import { notFound, type PageProps } from "@toufatech/lux";
import { getArticle, listArticles } from "../../../lib/articles.server";

// Liste des articles pour le sitemap.xml automatique.
export async function generateStaticParams() {
  return (await listArticles()).map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: PageProps<{ slug: string }>) {
  const a = await getArticle(params.slug);
  return { title: a?.titre ?? "Article introuvable", description: a?.texte };
}

export default async function Article({ params }: PageProps<{ slug: string }>) {
  const article = await getArticle(params.slug);
  if (!article) notFound();
  return (
    <article>
      <h1>{article.titre}</h1>
      <p>{article.texte}</p>
      <p><a href="/">← Retour</a></p>
    </article>
  );
}
