# Performance

## Comparatif : LUX, Next.js, Nuxt (Vue) et Vue seul

Même page dans les quatre : layout, CSS, liste chargée côté serveur, compteur interactif.
Même machine, même session (7 décembre 2026), dernières versions : **Next.js 16.5 + React 19.3**, **Nuxt 4.7 + Vue 3.5**, **Vue 3.5 + Vite 8.4**, **LUX 0.3**.
Nuxt est mesuré avec la compression activée (`nitro.compressPublicAssets`), sinon il enverrait 199 Ko au lieu de 67.

| Mesure | Next.js | Nuxt (Vue) | Vue seul | **LUX** |
|---|---|---|---|---|
| Build de production, sans cache | 5,4 s | 8,0 s | 0,7 s | **0,15 s** |
| Débit serveur (50 connexions) | 304–355 req/s | 700–758 req/s | — ¹ | **4 087–5 128 req/s** |
| Temps de réponse moyen | 139–163 ms | 65 ms | — ¹ | **9–12 ms** |
| JavaScript envoyé | 136,5 Ko | 67,2 Ko | 25,4 Ko | **4,5 Ko** |
| Poids total de la page | 140,6 Ko | 70,7 Ko | 27,4 Ko | **6,6 Ko** |
| Premier affichage, mobile 4G | 304 ms | 240–276 ms | 376 ms | 256–304 ms |
| Page interactive, mobile 4G | 846 ms | 467–524 ms | 542 ms | **470–497 ms** |
| HTML utile pour Google sans JS | ✅ | ✅ | ❌ page vide | ✅ |
| Mémoire du serveur après charge | 128 Mo | 198 Mo | — | 116 Mo |
| Dépendances installées | ~30 paquets, 368 Mo | ~418 paquets, 240 Mo | ~42 paquets, 55 Mo | ~18 paquets, 92 Mo ² |

¹ Vue seul n'a pas de serveur : il envoie une page vide et tout est construit dans le navigateur.
² Dont `sharp` (optimisation d'images, ~50 Mo) et TypeScript.

**À retenir**
- **Serveur** : LUX répond 6 à 17 fois plus de requêtes par seconde (moins de serveurs à payer, mieux face aux pics).
- **Poids** : 15 fois moins de données que Nuxt, 21 fois moins que Next.js : important sur les forfaits mobiles et les réseaux lents.
- **Mobile** : premier affichage à égalité avec Nuxt ; interactivité un peu plus rapide (≈ 8 %) ; nettement devant Next.js.
- **Vue seul** est léger, mais affiche une page vide tant que le JavaScript n'a pas tourné : mauvais pour le référencement et le premier affichage.
- Les écarts varient selon la machine et la page (± 20 % entre deux séries ici) : à remesurer sur un vrai projet.

Méthode : autocannon (50 connexions, 3 s d'échauffement, 10 s de mesure, deux séries) ; Chromium via Playwright, mobile 390 px, réseau 4G simulé (9 Mbit/s, 60 ms) et processeur 4× plus lent, médiane de 5 à 9 chargements.

## Accélérations intégrées
- **Zéro JavaScript par défaut.** Une page sans composant client n'envoie aucun JS (Next.js charge toujours React, environ 130 Ko).
- **Chargement des îlots au choix** avec `lux-load` : `visible` (par défaut), `idle`, `eager`, `media:(max-width: 768px)`, ou `none` (HTML seul).
- **Navigation instantanée sans routeur JavaScript.** Au survol d'un lien, le navigateur pré-rend la page suivante (Speculation Rules). Réglage avec `LUX_PREFETCH=prefetch|off`.
- **Rendu en parallèle.** Les composants async frères s'exécutent en même temps. Le rendu reste synchrone tant que rien n'est async.
- **Routage en accès direct.** Les routes fixes sont trouvées dans une table, sans être testées une par une.
- **Cache navigateur d'un an** sur tout le JS et le CSS, grâce à une empreinte dans le nom des fichiers.
- **Préchargement en une seule fois** du script de démarrage, des îlots de la page et de leurs dépendances.
- **CSS de moins de 10 Ko inclus dans la page**, ce qui économise un aller-retour réseau.
- **Compression Brotli et gzip.** Les fichiers sont pré-compressés au build. Les pages ont un ETag et répondent 304 si rien n'a changé.
- **En-tête `Link` de préchargement**, transformé en 103 Early Hints par Cloudflare.
- **Cache de page en une ligne** : `export const cache = 60` garde le HTML 60 secondes en mémoire.

Toutes se règlent dans `lux.config.ts`, rubrique `performance` : voir [reglages.md](reglages.md).
