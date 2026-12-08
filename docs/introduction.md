# Introduction

## LUX, c'est quoi ?

LUX est un **framework web** : un outil pour créer des sites et des applications web complets,
du site vitrine à la boutique en ligne, en JavaScript ou en TypeScript.

Il joue le même rôle que Next.js (pour React) ou Nuxt (pour Vue), avec trois partis pris :

1. **Le navigateur reçoit le moins de code possible.** Les pages sont préparées sur le serveur et
   arrivent toutes prêtes. Seules les parties cliquables (un panier, un menu, un formulaire
   dynamique) chargent du JavaScript, et seulement quand elles apparaissent à l'écran.
2. **La sécurité est déjà là.** Protection anti-robot des formulaires, en-têtes de sécurité,
   cookies et sessions sûrs, vérification des fichiers envoyés : rien à installer ni à régler.
3. **Tout est en français et simple à lire.** Les messages d'erreur, la documentation et les
   commentaires du code.

## À quoi ça ressemble

Une page est un fichier dans un dossier. Le dossier donne l'adresse :

```tsx
// app/bonjour/page.tsx  →  monsite.com/bonjour
export default function Bonjour() {
  return <h1>Bonjour Mayotte !</h1>;
}
```

Un élément interactif commence par `"use client"` :

```tsx
// components/Compteur.tsx
"use client";
import { signal } from "@toufatech/lux";

export default function Compteur() {
  const clics = signal(0);
  return <button onClick={() => clics.value++}>Clics : {clics}</button>;
}
```

C'est tout. Pas de configuration à écrire pour commencer.

## Ce que LUX fait pour vous

| Besoin | Avec LUX |
|---|---|
| Pages rapides | Rendu sur le serveur, préchargement de la page suivante au survol, pages en mémoire |
| Images, vidéos | Formats modernes et bonnes tailles automatiques, vidéo lisible tout de suite |
| Formulaires | Marchent sans JavaScript, protégés contre les robots et le CSRF |
| Comptes clients | Sessions chiffrées, mots de passe protégés (scrypt), pages réservées |
| Fichiers envoyés | Le vrai type est vérifié (un faux PDF piégé est refusé) |
| Styles | CSS, Sass, LESS, Tailwind, CSS Modules |
| Mise en ligne | Votre serveur, Docker, Vercel, Cloudflare ou un hébergement simple |

## Quand choisir LUX ?

**LUX est un bon choix** pour un site vitrine, une boutique, un site de contenus ou de médias,
une application de gestion : partout où la vitesse, la sécurité et la simplicité comptent.

**Préférez Next.js ou Nuxt** si votre équipe connaît déjà React ou Vue, si vous dépendez
d'une bibliothèque de composants React ou Vue précise, ou si un client exige un outil
utilisé depuis des années par des milliers d'entreprises. LUX est jeune : son écosystème
(modules, exemples, réponses sur les forums) est encore petit. Voir le [comparatif](comparatif.md).

## Ce qu'il faut savoir avant de commencer

- Les bases de **HTML** et **CSS**.
- Un peu de **JavaScript** (variables, fonctions, `import`). TypeScript est facultatif.
- Aucune connaissance de React ou de Vue n'est nécessaire.

Suite : [Installer LUX](installation.md).
