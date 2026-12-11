# Journal des versions

## 0.6.0 — Corail, le style en mots simples

**Nouveau**
- Corail : fichiers `.corail` écrits en mots simples (`fond lagon`, `arrondi`, `survol`…), sans accolades ni points-virgules. Chaque bloc donne une classe CSS unique et un composant prêt à l'emploi (`<Bouton>`), une variante est un simple mot (`<Bouton contour>`).
- Thème : bloc `couleurs` (variables CSS, mode sombre), bloc `page`, 13 couleurs, échelle d'espaces 0 à 8.
- Effets modernes sans JavaScript : `apparition` (au défilement), `monte` / `grossit` / `tourne` (survol), `degrade`, `flou` (verre), `collant`, `couvre`, `ratio`, `defile` (carrousel), `rogne`, fonds transparents (`fond blanc 80`).
- Mises en page sans media query : `grille`, `rangee`, `pile` ; états `survol`, `focus`, `appui`, `desactive`, `actif`, `mobile`, `tablette`, `ordi`, `sombre`.
- Sécurité : `url()`, `@import`, `expression()`, `!important`, accolades et points-virgules refusés ; balises `script`, `iframe`… interdites pour un composant.
- Accessibilité : contour de focus automatique sur boutons, liens et champs ; alerte de contraste (WCAG 4,5) à la compilation ; animations coupées si l'appareil le demande.
- Éditeur : un `.corail.d.ts` est écrit à côté de chaque fichier, VS Code propose les composants et leurs variantes.
- Développement : un `.corail` modifié met la page à jour sans la recharger (si ses blocs ne changent pas).
- `@toufatech/lux/corail` : le compilateur, pour les outils (éditeurs, simulateurs).

**Vérifié** : 63 tests, dont 9 pour Corail (compilation, sécurité, erreurs, contraste, rendu serveur, îlot, types).

## 0.5.0 — tout inclus : médias, comptes, fichiers, cache, styles

Comparé à Next.js 16 et à la documentation Vue : ce qui manquait a été ajouté, les défauts trouvés corrigés.

**Nouveau**
- Cookies (`@toufatech/lux/cookies`) : réglages sûrs par défaut, cookies signés et chiffrés. LUX ne pose toujours aucun cookie de lui-même.
- Comptes (`@toufatech/lux/auth`) : mots de passe scrypt, sessions chiffrées, `requireSession`, `safeReturnTo`.
- Fichiers (`@toufatech/lux/files`) : vrai type lu dans le contenu, `readUpload`, `download`.
- Cache : `export const cache = { ttl, stale, tags }`, `revalidateTag`, `revalidatePath`.
- `app/middleware.ts` (adresse normalisée : impossible à contourner), `error.tsx` par dossier.
- `redirects` et `headers` dans `lux.config.ts`.
- `<Video>`, `<Audio>`, `<Pdf>` ; GIF animé → WebP animé ; lecture vidéo par morceaux (Range).
- Îlots : `<For>` (liste à clés, le champ actif garde le focus), `<Show>`, `model` (liaison de formulaire).
- Styles : Sass, LESS, PostCSS / Tailwind, CSS Modules ; images et polices dans le CSS ; `import logo from "./logo.png"`.
- Développement : style remplacé sans recharger la page ; erreur de compilation affichée dans le navigateur.
- `lux create` ; installation directe depuis GitHub (`npx github:TOUFATECH/lux create`).
- Guide réécrit et réorganisé (Commencer, Essentiels, Approfondir, Bonnes pratiques, Référence, Comparatif).

**Corrigé**
- Après un formulaire, `redirect()` répond 303 : le navigateur ne renvoie plus le formulaire.
- CSS non minifié en production.
- SVG de `public/` servis en bac à sable (un script caché ne s'exécute plus).
- `url(/…)` et les polices npm dans le CSS faisaient échouer la compilation.
- Balise `<style>` vide sur les pages sans CSS.
- macOS : garde-fous inactifs dans un dossier atteint par un raccourci ; Windows : chemins dans les projets créés.

**Vérifié** : 54 tests (Linux, Windows, macOS sur GitHub), îlots dans Chrome, vitesse inchangée (≈ 7 000 req/s).

## 0.4.1 — projet de départ propre, Windows et macOS

- `create-lux` crée un projet propre (accueil, 404, dossiers prêts), sans démonstration : il sert pour tout type de site.
- Démo et boutique déplacées en sites de test internes (`test/fixtures`), jamais installés.
- macOS : les garde-fous (secrets, fichiers serveur) et les îlots ne marchaient pas dans un dossier atteint par un raccourci (/var → /private/var). Corrigé.
- Windows : préparation des modèles corrigée (chemins C:\ passés à import()).
- Tests automatiques GitHub : Linux, Windows, macOS ; publication npm à chaque version.

## 0.4.0 — installation et déploiement

**Installer**
- `npm create @toufatech/lux@latest` (et pnpm, yarn, bun) : 3 modèles (vide, vitrine, boutique), TypeScript ou JavaScript, dépendances installées, dépôt Git, `.env` avec un secret aléatoire.
- Modèles JavaScript tirés des modèles TypeScript, commentaires gardés.
- Chaque projet reçoit `Dockerfile` (3 étapes, Node 26 Alpine, sans droits administrateur, vérification de santé), `compose.yaml` et `.dockerignore`.
- Scripts `install/install.sh` (macOS, Linux) et `install/install.ps1` (Windows) : vérifient Node.js et proposent de l'installer.
- `lux doctor` : vérifie Node, dépendances, réglages, `LUX_SECRET`, port, `.gitignore`. `lux --version`.
- `/_lux/health` pour Docker et les hébergeurs.
- Node.js 22 minimum (20 n'est plus maintenu), 26 LTS conseillé ; message clair si trop ancien.
- Windows : chemins du manifeste CSS et `lux audit` corrigés.

**Déployer**
- Cœur Web standard (`Request` → `Response`) commun à toutes les cibles, 20 % plus rapide.
- `lux build --target cloudflare` (Workers, testé sur workerd), `--target vercel` (Build Output API v3), `--target static` (site statique).
- Optimiseurs d'images Vercel et Cloudflare : `images.loader`.

## 0.3.2 — comparatif élargi

- Comparatif mesuré LUX / Next.js 16.5 / Nuxt 4.7 (Vue) / Vue 3.5 seul : build, débit, poids, mobile, mémoire, dépendances (docs/performance.md).
- Pages de test Nuxt et Vue ajoutées dans bench/apps.

## 0.3.1 — validation visuelle

Revue image par image de toutes les pages (démo + boutique, mobile + ordi) et corrections :
- **Formulaires** : après une erreur de saisie, le formulaire réaffiché garde son heure d'origine signée → l'humain peut corriger et renvoyer tout de suite (avant : envoi ignoré en silence s'il corrigeait en moins de 1,5 s).
- Prix : séparateur des milliers visible (« 1 099,00 € » au lieu de « 1099,00 € »).
- Panier mobile : étiquettes Prix / Quantité / Total.
- Cibles tactiles agrandies (liens du pied de page, menus, « ← Catalogue ») : WCAG 2.2.
- Démo : menu espacé avec lien actif (pathname), lien vers la page JavaScript, logo plus contrasté, étiquettes au-dessus des champs, titre de la page docs.
- Boutique : visuels par catégorie (antenne Starlink, coque), page 404 expliquée, confirmation sans promesse d'e-mail non branché.
- Outil `test/browsers/captures.py` pour refaire la revue visuelle.

## 0.3.0 — boutique et images

- **Cookies** : LUX n'en gère plus aucun (outil retiré) ; le développeur gère les siens.
- **`request` et `pathname`** reçus par les pages, layouts et `generateMetadata` (lire ses cookies, marquer le lien actif). `request.url` porte le vrai protocole. Construit seulement si le code le lit.
- **Cache sûr** : alerte LUX Check si une page en cache (ou son layout) lit la requête ; mise en cache annulée automatiquement si ça arrive (`X-Lux-Cache: BYPASS`).
- **`<Image>`** : AVIF/WebP/original en plusieurs tailles, cache disque, protections SSRF/DoS (sharp 0.35).
- **`lux-delay`** : délai anti-robot réglable par formulaire, signé dans le jeton ; `security.formMinDelay` configurable.
- **examples/boutique** : vitrine, panier (cookie géré par la boutique), commande en 4 étapes, Stripe (ou mode démo), webhook signé, pages légales. Testée de bout en bout (Node, Chrome, Safari/WebKit).
- Corrigé : un clic rapide (< 1,5 s) sur un bouton était ignoré en silence ; Safari refusait le cookie Secure en HTTP local.

## 0.2.0 — réorganisation

- **Code rangé par rôle** : `core`, `config`, `router`, `render`, `server`, `security`, `build`, `cli`, `client`. Le serveur (650 lignes) est découpé en 6 fichiers.
- **Réglages centralisés** : `lux.config.ts` typé (`defineConfig`), valeurs vérifiées au démarrage, fichiers `.env` chargés automatiquement. Les variables d'environnement restent prioritaires.
- Bouclier et limites de débit isolés par serveur (plus d'état global).
- Démo dans `examples/demo/` avec `lux.config.ts`, `.env.example` et `lib/*.server.ts`.
- Tests rangés en `unit/`, `integration/`, `security/`, `browsers/` ; ajout des tests de réglages (27 au total).
- Documentation découpée en guides dans `docs/`.
- `LICENSE`, `CHANGELOG.md`, `.nvmrc`, `.editorconfig`.

## 0.1.0 — première version

- Routage par dossiers, layouts, pages async, routes API, actions de formulaire.
- Îlots `"use client"` à signaux, chargement au choix (`lux-load`).
- Navigation instantanée, CSS inclus, fichiers pré-compressés, cache d'un an.
- LUX Shield (anti-bot, honeypot, CSP, CSRF, Host, bannissement) et LUX Check (secrets, injections).
- Comparatif avec Next.js 16.5.
