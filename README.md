<p align="center"><img src="docs/assets/lux-icone-256.png" width="112" height="112" alt="Logo LUX"></p>

# LUX — le framework web de TOUFATECH

Framework full-stack sur le modèle de Next.js : routage par dossiers, rendu serveur, layouts, routes API, composants interactifs.
**Plus léger, plus rapide, protégé par défaut.** JavaScript ou TypeScript, au choix.

Inclus sans module à ajouter : formulaires anti-robot, cookies signés et chiffrés, comptes et sessions,
envoi de fichiers vérifié, images, GIF, vidéo, son et PDF optimisés, cache par étiquettes,
**Corail** (le style en mots simples), Sass / LESS / Tailwind, Docker, déploiement Vercel et Cloudflare.

| | Next.js 16.5 | Nuxt 4.7 (Vue) | **LUX** |
|---|---|---|---|
| Build | 5,4 s | 8,0 s | **0,15 s** |
| Requêtes/s | 304–355 | 700–758 | **4 087–5 128** |
| JavaScript envoyé | 136 Ko | 67 Ko | **4,5 Ko** |
| Interactif sur mobile 4G | 846 ms | 467–524 ms | **470–497 ms** |

Détails et méthode : [docs/performance.md](docs/performance.md)

## Démarrer

```bash
npx github:TOUFATECH/lux create mon-site      # directement depuis GitHub
cd mon-site
npm run dev                                   # http://localhost:3000
```

Une fois LUX publié sur npm : `npm create @toufatech/lux@latest mon-site` (ou pnpm / yarn / bun), et `npm install @toufatech/lux` pour l'ajouter à un projet existant.

Windows, macOS, Linux, Docker : [docs/installation.md](docs/installation.md). Il faut Node.js 22 ou plus (26 LTS conseillé).

## Un projet LUX

```
mon-site/
├── app/             pages, layouts, routes API (une URL = un dossier)
├── components/      composants ("use client" = interactif)
├── lib/             code métier (*.server.ts = jamais envoyé au navigateur)
├── public/          images, favicon
├── lux.config.ts    réglages du projet
└── .env             secrets (jamais sur GitHub)
```

```tsx
// app/page.tsx — rendu serveur, zéro JavaScript envoyé
export const metadata = { title: "Accueil" };
export default async function Page() {
  const articles = await listArticles();
  return <ul>{articles.map((a) => <li>{a.titre}</li>)}</ul>;
}
```

## Corail : le style en mots simples

```text
// app/accueil.corail
bouton
  fond lagon
  texte blanc
  arrondi
  contour
    fond transparent
    bord lagon
```

```tsx
import { Bouton } from "./accueil.corail";

<Bouton>Réserver</Bouton>
<Bouton contour>Plus d'infos</Bouton>
```

Un bloc = une classe CSS et un composant. Une variante = un mot. CSS pur, 0 Ko de JavaScript,
valeurs dangereuses refusées, contraste vérifié à la compilation : [docs/corail.md](docs/corail.md).

## Documentation

Le guide complet, dans l'ordre : **[docs/README.md](docs/README.md)**.

| Commencer | Les essentiels | Approfondir |
|---|---|---|
| [Introduction](docs/introduction.md) | [Pages et adresses](docs/pages.md) | [Cookies et connexion](docs/connexion.md) |
| [Installer](docs/installation.md) | [Composants interactifs](docs/composants.md) | [Fichiers](docs/fichiers.md) |
| [Votre premier projet](docs/premier-projet.md) | [Formulaires](docs/formulaires.md) | [Réglages](docs/reglages.md) |
| [Comparatif](docs/comparatif.md) | [Routes API](docs/routes-api.md) | [Où ranger ses fichiers](docs/ou-ranger.md) |
| [Référence complète](docs/reference.md) | [Styles](docs/styles.md) et [Corail](docs/corail.md) | [Sécurité](docs/securite.md) |
| | [Images et médias](docs/medias.md) | [Performance](docs/performance.md) |
| | [Données et cache](docs/donnees-et-cache.md) | [Déploiement](docs/deploiement.md) |

## Ce dépôt

```
lux/
├── src/             le framework (core, config, router, render, server, security, build, cli, client)
├── bin/lux.js       la commande « lux »
├── packages/create-lux/ npm create @toufatech/lux (création de projet)
├── templates/       projet de départ (accueil, 404, Docker, .env…)
├── install/         install.sh (macOS, Linux), install.ps1 (Windows)
├── test/            unit, integration, security, browsers, platforms
├── bench/           comparatif avec Next.js, Nuxt, Vue
├── docs/            guides
└── scripts/         compilation de LUX, préparation des modèles
```

## Feuille de route

1. Rendu en continu (streaming) avec `loading.tsx`
2. Traductions (i18n) intégrées
3. Cache et limites partagés entre serveurs (Redis, Cloudflare KV)
4. Outils de développement dans le navigateur, adresses typées
5. MDX, images de partage générées, kit de composants, API de plugins

Licence MIT — TOUFATECH, Mayotte.
