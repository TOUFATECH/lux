// Accueil : produits mis en avant. Page en cache 60 s (elle ne lit pas la requête).
import { listerProduits } from "../lib/produits.server";
import CarteProduit from "../components/produit/CarteProduit";

export const metadata = { title: "Accueil" };
export const cache = 60;

export default async function Accueil() {
  const produits = (await listerProduits()).filter((p) => p.stock > 0).slice(0, 4);
  return (
    <>
      <h1>Le high-tech livré chez toi à Mayotte</h1>
      <p>iPhone, Starlink et accessoires, livrés dans les 17 communes.</p>
      <div class="grille">
        {produits.map((p, i) => <CarteProduit produit={p} priorite={i < 2} />)}
      </div>
      <p><a class="bouton" href="/produits">Voir tout le catalogue</a></p>
    </>
  );
}
