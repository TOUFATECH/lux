# Performance

## Mesures contre Next.js 16.5 (même page, même machine)

Page identique : layout, CSS, liste rendue côté serveur, compteur interactif. Rendu serveur à chaque requête dans les deux cas.

| Mesure | Next.js 16.5 + React 19.3 | LUX 0.1 | Écart |
|---|---|---|---|
| Durée du build de production | 3,95 s | 0,14 s | **28× plus rapide** |
| Débit serveur (50 connexions) | 480 req/s | 6 477 req/s (bouclier de sécurité actif) | **13× plus** |
| Temps de réponse moyen | 103 ms | 6 ms | **17× plus court** |
| JavaScript envoyé au navigateur | 136,5 Ko | 4,3 Ko | **32× moins** |
| Poids total de la page | 140,6 Ko | 6,5 Ko | **21× moins** |
| Page interactive, mobile 4G + processeur ×4 | 639 ms | 415 ms | **35 % plus rapide** |
| Premier affichage (FCP), mobile 4G | 248 ms | 248 ms | égalité |

Conditions : outil autocannon pendant 10 s ; Chromium avec Playwright, médiane de 5 chargements.
Les résultats changent selon la machine et la page. Il faut refaire la mesure sur un vrai projet.

Pour refaire la mesure : voir [bench/README.md](../bench/README.md).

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
