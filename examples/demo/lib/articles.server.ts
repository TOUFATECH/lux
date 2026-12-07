// Données des articles. « .server.ts » = ce fichier ne peut JAMAIS partir dans le
// navigateur : le build échoue si un composant "use client" l'importe.
// C'est ici qu'on lirait la base de données (Supabase, Prisma…).

export interface Article {
  slug: string;
  titre: string;
  texte: string;
}

const ARTICLES: Article[] = [
  { slug: "bonjour", titre: "Bonjour LUX", texte: "Premier article servi par LUX." },
  { slug: "signaux", titre: "Comprendre les signaux", texte: "Un signal se met à jour tout seul dans le DOM." },
];

export async function listArticles(): Promise<Article[]> {
  return ARTICLES;
}

export async function getArticle(slug: string): Promise<Article | undefined> {
  return ARTICLES.find((a) => a.slug === slug);
}
