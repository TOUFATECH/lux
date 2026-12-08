# Formulaires

## Le principe

Un formulaire `<form method="post">` envoie ses données à la **même page**, qui les traite dans
sa fonction `action`. Il marche **même sans JavaScript** (vieux téléphone, connexion lente).

```tsx
import { redirect, type ActionArgs, type PageProps } from "@toufatech/lux";

type Retour = { erreur?: string; saisie?: { nom: string; email: string } };

export async function action({ formData }: ActionArgs): Promise<Retour | void> {
  const nom = String(formData.get("nom") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  if (nom.length < 2) return { erreur: "Indiquez votre nom.", saisie: { nom, email } };
  await enregistrer({ nom, email });
  redirect("/merci");
}

export default function Inscription({ actionData }: PageProps<{}, Retour>) {
  const s = actionData?.saisie;
  return (
    <form method="post">
      {actionData?.erreur && <p role="alert">{actionData.erreur}</p>}
      <label for="nom">Nom</label>
      <input id="nom" name="nom" value={s?.nom ?? ""} required />
      <label for="email">E-mail</label>
      <input id="email" name="email" type="email" value={s?.email ?? ""} required />
      <button>S'inscrire</button>
    </form>
  );
}
```

- **Erreur** : renvoyez un objet ; la page se réaffiche avec `actionData`. Renvoyez aussi la
  saisie pour que le visiteur n'ait pas à tout retaper.
- **Succès** : `redirect("/merci")`. Après un formulaire, LUX utilise automatiquement le code
  **303** : le navigateur affiche la nouvelle page, et un rechargement ne renvoie pas le formulaire.
- **Réponse sur mesure** : `action` peut aussi renvoyer une `Response`.

## Ce que reçoit `action`

| Argument | Contenu |
|---|---|
| `formData` | Les champs envoyés (`formData.get("nom")`), nettoyés des champs anti-robot |
| `request` | La requête complète |
| `params` | Morceaux dynamiques de l'adresse |
| `cookies` | Lire, poser, supprimer des cookies ([Cookies et connexion](connexion.md)) |

## Protection automatique

Chaque `<form method="post">` reçoit, sans rien écrire :

- un **champ piège** invisible : un robot le remplit, un humain non ;
- un **jeton signé** avec l'heure d'affichage : un envoi en moins de 1,5 s, un jeton faux ou
  vieux de plus de 2 h est refusé ;
- la **vérification de l'origine** (protection CSRF : un autre site ne peut pas envoyer à votre place) ;
- une **limite d'envois** par visiteur.

Un robot repéré voit une page normale, mais votre `action` n'est jamais exécutée.

Pour un bouton en un clic (« Retirer du panier »), enlevez le délai minimal :

```tsx
<form method="post" lux-delay={0}><button name="retirer" value={id}>Retirer</button></form>
```

Pour limiter plus fort (connexion, mot de passe oublié) :

```tsx
export const rateLimit = { max: 5, window: 600 };   // 5 essais par 10 minutes et par visiteur
```

## Plusieurs boutons dans un formulaire

```tsx
<button name="intention" value="enregistrer">Enregistrer</button>
<button name="intention" value="supprimer">Supprimer</button>
```

```tsx
export async function action({ formData }) {
  if (formData.get("intention") === "supprimer") …
}
```

## Envoyer un fichier

```tsx
<form method="post" enctype="multipart/form-data">
  <input type="file" name="photo" accept="image/*" />
  <button>Envoyer</button>
</form>
```

Puis vérifiez le fichier avec `readUpload` : [Fichiers](fichiers.md).

## Formulaire dynamique (sans rechargement)

Pour un formulaire qui répond sans recharger la page, utilisez un [îlot](composants.md) qui
appelle une [route API](routes-api.md) avec `fetch`.
