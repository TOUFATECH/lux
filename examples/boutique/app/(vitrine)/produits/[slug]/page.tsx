// Fiche produit. Le bouton « Ajouter au panier » est un simple formulaire :
// il marche même sans JavaScript. Protégé automatiquement par LUX (anti-bot, CSRF).
import { Image, notFound, type ActionArgs, type PageProps } from "@toufatech/lux";
import { listerProduits, trouverProduit } from "../../../../lib/produits.server";
import { ajouter, cookiePanier, idPanier, nouvelId } from "../../../../lib/panier.server";
import Prix from "../../../../components/produit/Prix";

export const cache = 60; // la page ne lit pas la requête : mise en cache sans risque

export async function generateStaticParams() {
  return (await listerProduits()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<{ slug: string }>) {
  const p = await trouverProduit(params.slug);
  return p ? { title: p.nom, description: p.description, openGraph: { image: p.image } } : { title: "Produit introuvable" };
}

// Ajout au panier : le cookie est écrit par le code de la boutique.
export async function action({ request, formData, params }: ActionArgs<{ slug: string }>) {
  const id = idPanier(request) ?? nouvelId();
  const quantite = Number(formData.get("quantite") ?? 1);
  const ok = await ajouter(id, params.slug, quantite);
  if (!ok) return { erreur: "Ce produit n'est plus disponible." };
  return new Response(null, { status: 303, headers: { Location: "/panier", "Set-Cookie": cookiePanier(id, request) } });
}

export default async function Fiche({ params, actionData }: PageProps<{ slug: string }, { erreur?: string }>) {
  const p = await trouverProduit(params.slug);
  if (!p) notFound();
  return (
    <div class="fiche">
      <Image src={p.image} alt={p.nom} width={600} height={450} sizes="(max-width: 768px) 100vw, 550px" priority />
      <div>
        <p><a class="retour" href="/produits">← Catalogue</a></p>
        <h1>{p.nom}</h1>
        <p class="prix" style="font-size:1.6rem"><Prix centimes={p.prix} /></p>
        <p>{p.description}</p>
        {actionData?.erreur && <p class="erreur" role="alert">{actionData.erreur}</p>}
        {p.stock > 0 ? (
          <form method="post" lux-delay={0}>
            <label for="quantite">Quantité</label>
            <input id="quantite" name="quantite" type="number" min="1" max={Math.min(p.stock, 10)} value="1" style="max-width:6rem" />
            <p><button type="submit">Ajouter au panier</button></p>
            <p style="color:var(--gris)">{p.stock <= 3 ? `Plus que ${p.stock} en stock` : "En stock"}</p>
          </form>
        ) : (
          <p class="erreur">Rupture de stock</p>
        )}
      </div>
    </div>
  );
}
