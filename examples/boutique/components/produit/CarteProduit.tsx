// Carte d'un produit dans les listes (rendue côté serveur, zéro JavaScript).
import { Image } from "@toufatech/lux";
import type { Produit } from "../../lib/produits.server";
import Prix from "./Prix";

export default function CarteProduit({ produit, priorite = false }: { produit: Produit; priorite?: boolean }) {
  return (
    <article class="carte-produit">
      <a href={`/produits/${produit.slug}`}>
        <Image src={produit.image} alt={produit.nom} width={400} height={300}
          sizes="(max-width: 600px) 50vw, 400px" priority={priorite} />
        <h3>{produit.nom}</h3>
      </a>
      <p><Prix centimes={produit.prix} /> {produit.stock === 0 && <span class="rupture">Rupture</span>}</p>
    </article>
  );
}
