// Catalogue avec filtre par catégorie (/produits?categorie=telephones).
// En cache 60 s : la clé de cache inclut ?categorie=…, chaque filtre a sa version.
import type { PageProps } from "@toufatech/lux";
import { CATEGORIES, listerProduits } from "../../../lib/produits.server";
import CarteProduit from "../../../components/produit/CarteProduit";

export const cache = 60;

export async function generateMetadata({ searchParams }: PageProps) {
  const cat = CATEGORIES[searchParams.categorie as keyof typeof CATEGORIES];
  return { title: cat ?? "Tous les produits" };
}

export default async function Catalogue({ searchParams }: PageProps) {
  const categorie = searchParams.categorie in CATEGORIES ? searchParams.categorie : undefined;
  const produits = await listerProduits(categorie);
  return (
    <>
      <h1>{categorie ? CATEGORIES[categorie as keyof typeof CATEGORIES] : "Tous les produits"}</h1>
      <nav class="filtres" aria-label="Catégories">
        <a href="/produits" aria-current={!categorie ? "true" : undefined}>Tout</a>
        {Object.entries(CATEGORIES).map(([k, v]) => (
          <a href={`/produits?categorie=${k}`} aria-current={categorie === k ? "true" : undefined}>{v}</a>
        ))}
      </nav>
      <div class="grille">{produits.map((p) => <CarteProduit produit={p} />)}</div>
    </>
  );
}
