# Comparatif : LUX, Next.js, Nuxt et Vue

Versions comparées : **Next.js 16** (React), **Nuxt 4** (Vue), **Vue 3.5** seul, **LUX 0.5**.
Les mesures de vitesse sont dans [Performance](performance.md).

## En bref

| | Next.js | Nuxt | Vue seul | **LUX** |
|---|---|---|---|---|
| Langage des composants | React | Vue | Vue | JSX + signaux |
| Pages préparées sur le serveur | ✅ | ✅ | ❌ (à monter soi-même) | ✅ |
| Une adresse = un dossier | ✅ | ✅ | ❌ (vue-router à écrire) | ✅ |
| JavaScript envoyé, page simple | ~136 Ko | ~67 Ko | ~25 Ko | **~4,5 Ko** (0 sans îlot) |
| Documentation et erreurs en français | ❌ | ❌ | ✅ (traduction officielle) | ✅ |
| Écosystème (modules, exemples, aide) | Très large | Large | Très large | **Jeune** |

## Fonction par fonction

| Fonction | Next.js | Nuxt | **LUX** |
|---|---|---|---|
| Formulaires qui marchent sans JavaScript | ✅ Server Actions | ➖ à construire | ✅ `action()` |
| Protection anti-robot des formulaires | ➖ à ajouter | ➖ à ajouter | ✅ intégrée |
| Redirection après formulaire sans double envoi | ✅ | — | ✅ (303 automatique) |
| Cookies | ✅ `cookies()` | ✅ `useCookie` | ✅ + signés et chiffrés intégrés |
| Sessions et mots de passe | ➖ guide + bibliothèque (Auth.js…) | ➖ module `nuxt-auth-utils` | ✅ intégrés (scrypt, AES-GCM) |
| Middleware (contrôle avant les pages) | ✅ (plusieurs failles de contournement corrigées en 2025-2026) | ✅ | ✅ adresse normalisée, testée contre les contournements |
| Vérification du vrai type des fichiers envoyés | ➖ à ajouter | ➖ à ajouter | ✅ `readUpload` |
| Téléchargement sûr (noms accentués, bac à sable) | ➖ à écrire | ➖ à écrire | ✅ `download` |
| Images optimisées (AVIF, WebP, tailles) | ✅ `next/image` | ✅ module `@nuxt/image` | ✅ `<Image>` |
| GIF animé optimisé | ➖ servi tel quel | ➖ selon le fournisseur | ✅ WebP animé |
| Vidéo, son, PDF | ➖ guide « Videos » | ➖ | ✅ `<Video>`, `<Audio>`, `<Pdf>` |
| Vidéo lisible par morceaux (Safari) | ✅ | ✅ | ✅ |
| Cache de page | ✅ | ✅ `routeRules` | ✅ `export const cache` |
| Ancienne page servie pendant le recalcul | ✅ | ✅ | ✅ `stale` |
| Vider le cache par étiquette | ✅ `revalidateTag` | ➖ | ✅ `revalidateTag` |
| Page d'erreur par section | ✅ `error.js` | ✅ | ✅ `error.tsx` |
| Redirections et en-têtes dans les réglages | ✅ | ✅ | ✅ |
| Sass, LESS, Tailwind, CSS Modules | ✅ | ✅ | ✅ |
| Polices hébergées soi-même | ✅ `next/font` | ✅ module | ✅ via `@fontsource` (documenté) |
| Listes réactives à clés, liaison de formulaire | React (`key`, état contrôlé) | ✅ `v-for :key`, `v-model` | ✅ `<For>`, `model` |
| Erreur de compilation dans le navigateur | ✅ | ✅ | ✅ |
| Contrôle de sécurité du code au build | ➖ | ➖ | ✅ LUX Check (clés secrètes, fichiers serveur…) |
| Création de projet en une commande | ✅ | ✅ | ✅ |
| Docker prêt à l'emploi | ➖ exemple à copier | ➖ | ✅ `Dockerfile` créé avec le projet |
| Déploiement Vercel, Cloudflare, Docker, statique | ✅ | ✅ | ✅ |

✅ intégré · ➖ possible avec du code ou un module en plus · — sans objet

## Ce qui est différent dans la façon d'écrire

- **Pas de hooks React.** Au lieu de `useState`, LUX utilise des signaux (`signal`, `computed`),
  proches de `ref` et `computed` de Vue.
- **Tout est serveur par défaut.** Seuls les composants marqués `"use client"` envoient du
  JavaScript. Dans Nuxt, toute la page est « hydratée » côté navigateur.
- **Des balises HTML normales** : `<a href>` pour les liens (pas de `<Link>`), `class` accepté
  (pas seulement `className`), `<form method="post">` pour les formulaires.
- **Les outils sensibles sont séparés** (`@toufatech/lux/auth`, `/cookies`, `/files`) : les
  importer dans un composant du navigateur est impossible.

## Ce qui manque encore à LUX (honnêtement)

| Manque | Chez les autres | Contournement aujourd'hui |
|---|---|---|
| Rendu en continu (*streaming*) d'une page lente, avec `loading` | Next.js, Nuxt | Garder les pages en cache (`stale`), paralléliser les composants `async` |
| Traductions (i18n) intégrées | Next.js (guide), Nuxt (module officiel) | Dossier `app/[langue]/` + fichiers de traduction |
| Outils de développement dans le navigateur (DevTools) | Nuxt DevTools, Vue DevTools | Messages de LUX dans le terminal et le navigateur |
| Images de partage générées (Open Graph) | Next.js `ImageResponse` | Images préparées à l'avance dans `public/` |
| MDX (Markdown avec composants) | Next.js, Nuxt Content | Markdown converti par une bibliothèque |
| Adresses typées (autocomplétion des liens) | Next.js, Nuxt | — |
| Bibliothèques de composants prêtes (shadcn, Vuetify…) | Très nombreuses | Composants maison, CSS ou Tailwind |
| Recul : années de production, milliers d'entreprises | Oui | — |

Ces points sont dans la feuille de route du [README](../README.md).

## Lequel choisir ?

- **LUX** : vitesse maximale, sécurité incluse, petite équipe francophone, sites vitrines,
  boutiques, contenus et médias, applications de gestion.
- **Next.js** : équipe React, besoin d'une bibliothèque React précise, très gros projet avec
  beaucoup de développeurs.
- **Nuxt** : équipe Vue, besoin de ses modules (i18n, contenu, DevTools).
- **Vue seul** : application entièrement dans le navigateur (tableau de bord interne) où le
  référencement ne compte pas.
