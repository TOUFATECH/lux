# Pages et adresses

## Une adresse = un dossier

| Fichier | Adresse |
|---|---|
| `app/page.tsx` | `/` |
| `app/a-propos/page.tsx` | `/a-propos` |
| `app/produits/[id]/page.tsx` | `/produits/42` → `params.id = "42"` |
| `app/docs/[...chemin]/page.tsx` | `/docs/a/b` → `params.chemin = ["a", "b"]` |
| `app/(boutique)/panier/page.tsx` | `/panier` (un dossier entre parenthèses range sans changer l'adresse) |
| `app/_outils/…` | ignoré (dossier privé, commence par `_`) |
| `app/api/avis/route.ts` | route API `/api/avis` ([Routes API](routes-api.md)) |

Si deux pages peuvent correspondre, la plus précise gagne : `/produits/nouveau` (fixe) passe
avant `/produits/[id]` (dynamique), qui passe avant `[...chemin]` (attrape-tout).

## Les fichiers spéciaux

| Fichier | Rôle |
|---|---|
| `page.tsx` | La page de ce dossier |
| `layout.tsx` | Mise en page autour de toutes les pages du dossier et des sous-dossiers |
| `not-found.tsx` | Page 404 (à la racine de `app/`) |
| `error.tsx` | Page affichée si une page de ce dossier plante |
| `route.ts` | Route API (pas de page dans le même dossier) |
| `middleware.ts` | Contrôle commun avant chaque page (à la racine de `app/`, voir [Connexion](connexion.md)) |

Toutes les extensions marchent : `.tsx`, `.ts`, `.jsx`, `.js`.

## Une page

```tsx
import { notFound, redirect, type PageProps } from "@toufatech/lux";

export const metadata = { title: "Produit", description: "…" };

export default async function Produit({ params }: PageProps<{ id: string }>) {
  const produit = await lireProduit(params.id);   // une page peut attendre une base, une API…
  if (!produit) notFound();                        // → page 404
  if (produit.remplacePar) redirect(`/produits/${produit.remplacePar}`, 308);
  return <h1>{produit.nom}</h1>;
}
```

Ce que reçoit une page :

| Prop | Contenu |
|---|---|
| `params` | Morceaux dynamiques de l'adresse (`id`, `slug`…) |
| `searchParams` | Paramètres `?tri=prix` |
| `pathname` | Adresse affichée, ex. `/produits/42` |
| `request` | Requête standard (en-têtes, cookies). Lue seulement si vous l'utilisez. |
| `actionData` | Résultat du formulaire après un envoi ([Formulaires](formulaires.md)) |

Ce qu'une page peut exporter :

| Export | Rôle |
|---|---|
| `default` | Le contenu (peut être `async`) |
| `metadata` ou `generateMetadata()` | Titre, description, partage sur les réseaux |
| `generateStaticParams()` | Liste des adresses dynamiques (sitemap, site statique) |
| `action()` | Traitement d'un `<form method="post">` |
| `cache` | Garder la page en mémoire ([Données et cache](donnees-et-cache.md)) |
| `rateLimit` | Limite d'envois par visiteur, ex. `{ max: 5, window: 60 }` |
| `csp` | Ajouts à la politique de sécurité (ex. autoriser une vidéo YouTube) |

## La mise en page (layout)

```tsx
import type { LayoutProps, Metadata } from "@toufatech/lux";
import "./globals.css";

export const metadata: Metadata = {
  title: { template: "%s | Ma boutique", default: "Ma boutique" },
};

export default function Racine({ children, pathname }: LayoutProps) {
  return (
    <>
      <header>…</header>
      <main>{children}</main>
      <footer>…</footer>
    </>
  );
}
```

LUX écrit lui-même `<html>`, `<head>` et `<body>`. Les layouts s'emboîtent :
`app/layout.tsx` entoure `app/compte/layout.tsx`, qui entoure `app/compte/commandes/page.tsx`.

## Page 404

`app/not-found.tsx` s'affiche pour une adresse inconnue, ou quand une page appelle `notFound()`.
Elle utilise la mise en page racine.

## Page d'erreur

Si une page plante (base indisponible, bug…), le visiteur voit le fichier `error.tsx` le plus
proche, **à l'intérieur de la mise en page** de son dossier (le menu reste visible) :

```tsx
// app/produits/error.tsx
import type { ErrorPageProps } from "@toufatech/lux";

export default function Erreur({ error }: ErrorPageProps) {
  return (
    <section>
      <h1>Ce produit n'a pas pu s'afficher</h1>
      <p>Réessayez dans un instant. Référence : {error.reference}</p>
    </section>
  );
}
```

En production, `error.message` est un texte générique : **aucun détail technique** (requête SQL,
mot de passe…) n'est jamais montré au visiteur. La référence permet de retrouver l'erreur
complète dans les journaux du serveur. En développement, le vrai message et la pile s'affichent.

## Liens et navigation

Utilisez de simples `<a href="/contact">`. LUX prépare la page suivante dès que la souris
survole un lien : le clic est instantané, sans code à écrire. Les liens de déconnexion ou de
suppression ne sont jamais préparés à l'avance.

## Métadonnées (référencement)

```tsx
export const metadata = {
  title: "Chaussures de sport",
  description: "Livraison à Mayotte en 48 h.",
  openGraph: { image: "/images/partage.jpg" },
};

// ou calculées :
export async function generateMetadata({ params }) {
  const p = await lireProduit(params.id);
  return { title: p.nom, description: p.resume };
}
```

`sitemap.xml` et `robots.txt` sont générés automatiquement (réglez `site.url` dans `lux.config.ts`).
