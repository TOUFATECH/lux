# Données et cache

## Lire des données dans une page

Une page (ou n'importe quel composant serveur) peut être `async` et attendre une base de
données, une API, un fichier :

```tsx
export default async function Produits() {
  const produits = await db.query("SELECT id, nom, prix FROM produits WHERE actif = $1", [true]);
  return <ul>{produits.map((p) => <li>{p.nom} — {p.prix} €</li>)}</ul>;
}
```

Plusieurs composants `async` côte à côte se chargent **en parallèle** : ils ne s'attendent pas.

Rangez l'accès aux données dans un fichier `lib/*.server.ts` : il ne peut jamais finir dans le
JavaScript envoyé au navigateur (le build s'arrête si un îlot l'importe).

**Requêtes SQL** : passez toujours les valeurs en paramètres (`$1`, `?`), jamais avec `${…}`
dans le texte de la requête. LUX Check vous prévient s'il voit une requête construite à la main.

## Garder une page en mémoire

```tsx
export const cache = 3600;   // la page est calculée une fois par heure
```

Les visiteurs suivants reçoivent la page en mémoire **instantanément**, sans requête à la base.

### Servir l'ancienne version pendant le recalcul

```tsx
export const cache = { ttl: 60, stale: 3600 };
```

- pendant 60 s : page servie telle quelle ;
- ensuite, jusqu'à 1 h : l'ancienne version est servie **immédiatement**, pendant qu'une version
  fraîche est préparée en arrière-plan (une seule fois, même si 1 000 visiteurs arrivent).

Le visiteur n'attend jamais le recalcul.

### Vider le cache après une modification

Donnez des étiquettes à vos pages :

```tsx
// app/produits/page.tsx
export const cache = { ttl: 3600, tags: ["produits"] };

// app/produits/[id]/page.tsx : étiquettes selon l'adresse
export const cache = { ttl: 3600, tags: (params) => ["produits", `produit-${params.id}`] };
```

Puis videz-les quand les données changent :

```tsx
import { revalidateTag, revalidatePath } from "@toufatech/lux/cache";

export async function action({ formData }) {
  await modifierProduit(formData);
  revalidateTag("produits");      // toutes les pages « produits »
  revalidatePath("/");            // la page d'accueil
  revalidatePath("/blog/*");      // tout un dossier
}
```

### Ce qui n'est jamais mis en cache

Une page qui lit la requête (cookies, session, en-têtes) dépend du visiteur : LUX **refuse**
de la garder en mémoire (en-tête `X-Lux-Cache: BYPASS`) pour qu'un client ne voie jamais la page
d'un autre. LUX Check le signale au moment du build.

L'en-tête `X-Lux-Cache` indique ce qui s'est passé : `MISS` (calculée), `HIT` (en mémoire),
`STALE` (ancienne version, recalcul en cours), `BYPASS` (non gardée).

### Sur Vercel et Cloudflare

Chaque instance du serveur a sa propre mémoire. `revalidateTag` vide l'instance qui reçoit la
modification ; les autres gardent leur copie jusqu'à la fin du `ttl`. Choisissez un `ttl` court
pour les données qui changent souvent.

## Données dans un îlot

Un composant `"use client"` ne peut pas être `async`. Deux solutions :

1. **Passer les données en props** depuis la page (le plus rapide : déjà dans le HTML).
2. **Charger avec `fetch`** une [route API](routes-api.md) :

```tsx
"use client";
import { signal, effect, For } from "@toufatech/lux";

export default function Avis() {
  const avis = signal<{ id: number; texte: string }[]>([]);
  effect(() => { fetch("/api/avis").then((r) => r.json()).then((d) => (avis.value = d)); });
  return <ul><For each={avis} key={(a) => a.id}>{(a) => <li>{a.texte}</li>}</For></ul>;
}
```
