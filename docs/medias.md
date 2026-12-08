# Images et médias

Rangez vos fichiers dans `public/` : `public/images/logo.png` est servi à l'adresse `/images/logo.png`.

## Images : `<Image>`

```tsx
import { Image } from "@toufatech/lux";

<Image src="/images/produit.jpg" alt="Sac en wax" width={600} height={450} />
<Image src="/images/bandeau.jpg" alt="" width={1600} height={600} priority sizes="100vw" />
```

LUX produit automatiquement :

- les formats **AVIF et WebP** (deux à cinq fois plus légers que le JPEG), avec repli pour les vieux navigateurs ;
- **plusieurs tailles** : un téléphone télécharge l'image en 480 px, pas en 1 600 ;
- le **chargement différé** : une image en bas de page n'est téléchargée que quand on s'en approche.

| Prop | Rôle |
|---|---|
| `alt` | **Obligatoire** : description pour les malvoyants et Google (`""` pour une image décorative) |
| `width`, `height` | Réservent la place : la page ne « saute » pas pendant le chargement |
| `sizes` | Largeur réelle à l'écran, ex. `"(max-width: 768px) 100vw, 400px"` |
| `priority` | Image principale en haut de page : chargée en premier |

Les images converties sont gardées sur le disque (`.lux-cache/`) et en cache un an dans le navigateur.
Sur Vercel et Cloudflare, c'est l'optimiseur de la plateforme qui travaille ([Déploiement](deploiement.md)).

## GIF animés

```tsx
<Image src="/images/animation.gif" alt="Démonstration" width={480} height={270} />
```

Le GIF est converti en **WebP animé**, souvent 3 à 10 fois plus léger, et l'animation est conservée.
Pour une animation longue, une vidéo est encore plus légère : voir `gif` ci-dessous.

## Vidéo : `<Video>`

```tsx
import { Video } from "@toufatech/lux";

<Video
  src={[{ src: "/videos/presentation.webm" }, { src: "/videos/presentation.mp4" }]}
  poster="/images/affiche.jpg"
  width={1280}
  height={720}
  title="Présentation de la boutique"
  captions={[{ src: "/videos/presentation.fr.vtt", lang: "fr", label: "Français", default: true }]}
/>

{/* À la place d'un GIF : lecture automatique, en boucle, sans son ni boutons */}
<Video src="/videos/boucle.mp4" gif width={480} height={270} />
```

Réglages automatiques :

- **rien n'est téléchargé avant la lecture**, sauf l'image d'affiche (`poster`) ;
- la vidéo est **envoyée par morceaux** : lecture immédiate, on peut avancer où l'on veut, et
  Safari (iPhone, Mac) accepte de la lire ;
- lecture **dans la page** sur iPhone (pas de plein écran forcé) ;
- en lecture automatique, le son est coupé (obligatoire pour les navigateurs).

Plusieurs sources : le navigateur prend la première qu'il sait lire. Mettez WebM (plus léger) avant MP4.

**Vidéo YouTube ou Vimeo** : ajoutez le site à la politique de sécurité de la page :

```tsx
export const csp = { "frame-src": "https://www.youtube-nocookie.com" };
```

## Son : `<Audio>`

```tsx
import { Audio } from "@toufatech/lux";

<Audio src="/sons/episode-1.mp3" title="Épisode 1 : créer son entreprise à Mayotte" />
```

## PDF : `<Pdf>`

```tsx
import { Pdf } from "@toufatech/lux";

<Pdf src="/documents/catalogue.pdf" title="Catalogue 2027" />
```

Affiche le PDF dans la page, avec un lien de téléchargement toujours visible (beaucoup de
téléphones n'affichent pas les PDF intégrés).

## Autres documents

Un simple lien suffit ; l'attribut `download` propose l'enregistrement :

```tsx
<a href="/documents/tarifs.xlsx" download>Télécharger les tarifs (Excel)</a>
```

LUX connaît les types de fichiers courants : Word, Excel, PowerPoint, OpenDocument, ZIP, EPUB,
MP3, WAV, FLAC, OGG, MP4, WebM, MOV, sous-titres VTT, polices, modèles 3D, WebAssembly…

Pour un document **privé** (facture, contrat), ne le mettez pas dans `public/` : servez-le par
une route API après vérification de la session, avec `download()` ([Fichiers](fichiers.md)).

## Sécurité des médias

- Un SVG ouvert directement ne peut **exécuter aucun script** (bac à sable).
- L'optimiseur d'images n'accepte que des fichiers de `public/`, des largeurs et formats prévus,
  et 50 mégapixels au maximum : impossible de le détourner ou de le saturer.
