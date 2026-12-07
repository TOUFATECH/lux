// Panier : lit le cookie (request) → jamais mis en cache.
// Modifier une quantité ou retirer un produit = formulaires simples (marchent sans JS).
// lux-delay={0} : boutons en un clic, pas de délai minimal anti-robot (le piège invisible reste actif).
import type { ActionArgs, PageProps } from "@toufatech/lux";
import { idPanier, lirePanier, modifier } from "../../../lib/panier.server";
import { formatPrix, MENTION_TVA } from "../../../lib/prix";
import Etapes from "../../../components/commande/Etapes";

export const metadata = { title: "Panier", robots: "noindex" };

export async function action({ request, formData }: ActionArgs) {
  const id = idPanier(request);
  if (id) await modifier(id, String(formData.get("produit")), Number(formData.get("quantite")));
  return new Response(null, { status: 303, headers: { Location: "/panier" } });
}

export default async function PagePanier({ request, pathname }: PageProps) {
  const panier = await lirePanier(idPanier(request));
  if (panier.lignes.length === 0) {
    return (<><h1>Ton panier</h1><p class="info">Ton panier est vide.</p><p><a class="bouton" href="/produits">Voir les produits</a></p></>);
  }
  return (
    <>
      <Etapes pathname={pathname} />
      <h1>Ton panier</h1>
      <table class="panier">
        <thead><tr><th>Produit</th><th>Prix</th><th>Quantité</th><th>Total</th><th><span class="sr-only">Retirer</span></th></tr></thead>
        <tbody>
          {panier.lignes.map((l) => (
            <tr>
              <td><a href={`/produits/${l.produit.slug}`}>{l.produit.nom}</a></td>
              <td data-label="Prix">{formatPrix(l.produit.prix)}</td>
              <td data-label="Quantité">
                <form method="post" lux-delay={0}>
                  <input type="hidden" name="produit" value={l.produit.slug} />
                  <label class="sr-only" for={`q-${l.produit.slug}`}>Quantité</label>
                  <input id={`q-${l.produit.slug}`} name="quantite" type="number" min="1" max="10" value={String(l.quantite)} />{" "}
                  <button type="submit">OK</button>
                </form>
              </td>
              <td data-label="Total"><strong>{formatPrix(l.total)}</strong></td>
              <td>
                <form method="post" lux-delay={0}>
                  <input type="hidden" name="produit" value={l.produit.slug} />
                  <input type="hidden" name="quantite" value="0" />
                  <button type="submit" class="lien" aria-label={`Retirer ${l.produit.nom}`}>Retirer</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div class="totaux">
        <p><span>Sous-total</span><span>{formatPrix(panier.sousTotal)}</span></p>
        <p><span>Livraison</span><span>{panier.livraison ? formatPrix(panier.livraison) : "Offerte"}</span></p>
        <p class="total"><span>Total</span><span data-testid="total">{formatPrix(panier.total)}</span></p>
        <p style="font-size:.85rem;color:var(--gris)">{MENTION_TVA}</p>
        <p><a class="bouton" href="/commande/livraison" style="width:100%;text-align:center">Commander</a></p>
      </div>
    </>
  );
}
