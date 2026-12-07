// Étape 2 : adresse de livraison (formulaire serveur, marche sans JS).
import type { ActionArgs, PageProps } from "@toufatech/lux";
import { idPanier, lirePanier } from "../../../lib/panier.server";
import { COMMUNES, commandeEnCours, creerOuMettreAJour, validerAdresse, type Adresse } from "../../../lib/commandes.server";

export const metadata = { title: "Livraison", robots: "noindex" };
export const rateLimit = { max: 20, window: 60 };

const champ = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function action({ request, formData }: ActionArgs) {
  const id = idPanier(request);
  const panier = await lirePanier(id);
  if (!id || panier.lignes.length === 0) return new Response(null, { status: 303, headers: { Location: "/panier" } });
  const adresse: Adresse = {
    nom: champ(formData, "nom"),
    email: champ(formData, "email").toLowerCase(),
    telephone: champ(formData, "telephone"),
    adresse: champ(formData, "adresse"),
    commune: champ(formData, "commune"),
  };
  const erreur = validerAdresse(adresse);
  if (erreur) return { erreur, adresse };
  creerOuMettreAJour(id, panier, adresse);
  return new Response(null, { status: 303, headers: { Location: "/commande/paiement" } });
}

export default async function Livraison({ request, actionData }: PageProps<{}, { erreur: string; adresse: Adresse }>) {
  const id = idPanier(request);
  const panier = await lirePanier(id);
  if (panier.lignes.length === 0) return <p class="info">Ton panier est vide. <a href="/produits">Voir les produits</a></p>;
  // Valeurs déjà saisies (après une erreur, ou commande en cours)
  const a: Partial<Adresse> = actionData?.adresse ?? (id ? commandeEnCours(id)?.adresse : undefined) ?? {};
  return (
    <>
      <h1>Livraison</h1>
      {actionData?.erreur && <p class="erreur" role="alert">{actionData.erreur}</p>}
      <form method="post" style="max-width:520px">
        <label for="nom">Nom complet</label>
        <input id="nom" name="nom" required autocomplete="name" value={a.nom ?? ""} />
        <label for="email">E-mail</label>
        <input id="email" name="email" type="email" required autocomplete="email" value={a.email ?? ""} />
        <label for="telephone">Téléphone</label>
        <input id="telephone" name="telephone" type="tel" required autocomplete="tel" placeholder="0639 12 34 56" value={a.telephone ?? ""} />
        <label for="adresse">Adresse</label>
        <input id="adresse" name="adresse" required autocomplete="street-address" value={a.adresse ?? ""} />
        <label for="commune">Commune</label>
        <select id="commune" name="commune" required>
          <option value="">— Choisir —</option>
          {COMMUNES.map((c) => <option value={c} selected={a.commune === c}>{c}</option>)}
        </select>
        <p><button type="submit">Continuer vers le paiement</button></p>
      </form>
    </>
  );
}
