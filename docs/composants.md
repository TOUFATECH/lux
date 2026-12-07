# Composants interactifs (îlots) et signaux

## Serveur par défaut, interactif sur demande

Tout composant est rendu **sur le serveur** et n'envoie **aucun JavaScript**.
Ajoute `"use client"` en première ligne pour le rendre interactif : c'est un **îlot**.

```tsx
"use client";
import { signal, computed } from "@toufatech/lux";

export default function Compteur({ start = 0 }: { start?: number }) {
  const n = signal(start);                     // valeur réactive (pas de useState)
  const double = computed(() => n.value * 2);  // valeur dérivée
  return <button onClick={() => n.value++}>{n} (×2 = {double})</button>;
}
```

Pas de React ni de DOM virtuel : quand un signal change, seul le texte ou l'attribut qui l'utilise est mis à jour.

| Outil | Rôle |
|---|---|
| `signal(v)` | Valeur réactive, lue et écrite avec `.value` |
| `computed(() => …)` | Valeur calculée à partir d'autres signaux |
| `effect(() => …)` | Code relancé quand un signal lu change |
| `batch(() => …)` | Plusieurs changements, une seule mise à jour |

## Quand charger le JavaScript : `lux-load`

```tsx
<Compteur lux-load="visible" />                  {/* défaut : quand il arrive à l'écran */}
<Chat lux-load="idle" />                         {/* quand le navigateur est au repos */}
<Panier lux-load="eager" />                      {/* tout de suite */}
<Menu lux-load="media:(max-width: 768px)" />     {/* seulement sur mobile */}
<Carte lux-load="none" />                        {/* HTML seul, zéro JS */}
```

## Images : `<Image>`

```tsx
import { Image } from "@toufatech/lux";

<Image src="/images/produit.jpg" alt="iPhone 16" width={600} height={450}
  sizes="(max-width: 768px) 100vw, 600px" priority />
```

- Génère **AVIF + WebP + format d'origine** en plusieurs largeurs : chaque écran télécharge la plus petite image suffisante (240 px sur mobile au lieu de 1 200).
- `alt` obligatoire ; `width`/`height` évitent que la page saute au chargement.
- `priority` pour l'image principale en haut de page (chargée tout de suite) ; les autres se chargent quand elles arrivent à l'écran.
- Images de `public/` uniquement ; une URL externe est affichée telle quelle.
- Nécessite `sharp` (installé avec LUX). Réglages : `images` dans `lux.config.ts`.

## JavaScript ou TypeScript

`.js`, `.jsx`, `.ts`, `.tsx` sont acceptés, même mélangés. Le JSX marche aussi dans les `.js`.

## Variables d'environnement dans un îlot

Seules les variables **`LUX_PUBLIC_*`** sont lisibles dans le navigateur. Toute autre (`process.env.DATABASE_URL`…) fait échouer le build : elle resterait sinon visible par tous.

## Différences avec React / Next.js

- Signaux au lieu des hooks (`useState`, `useEffect`) ; les bibliothèques React ne sont pas compatibles.
- Un composant client ne peut pas être `async` (seuls les composants serveur le peuvent).
- Dans un îlot, pour envoyer des données : `fetch` vers une route API (les actions de page sont pour les formulaires serveur).
- `innerHTML` est interdit dans un îlot (risque XSS) : écris du JSX.
