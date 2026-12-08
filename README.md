<p align="center"><img src="docs/assets/lux-icone-256.png" width="112" height="112" alt="Logo LUX"></p>

# LUX — le framework web de TOUFATECH

Framework full-stack sur le modèle de Next.js : routage par dossiers, rendu serveur, layouts, routes API, composants interactifs.
**Plus léger, plus rapide, protégé par défaut.** JavaScript ou TypeScript, au choix.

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

## Documentation

| Guide | Contenu |
|---|---|
| [Installer](docs/installation.md) | Windows, macOS, Linux, Docker, `create-lux`, `lux doctor` |
| [Démarrer](docs/demarrage.md) | Commandes, rangement d'un projet |
| [Où ranger ses fichiers](docs/ou-ranger.md) | Pages, onglets, cookies, organisation d'une boutique en ligne |
| [Routage](docs/routage.md) | Pages, layouts, URL dynamiques, actions, routes API |
| [Composants](docs/composants.md) | Îlots, signaux, `lux-load`, `<Image>`, JS ou TS |
| [Réglages](docs/reglages.md) | `lux.config.ts`, `.env`, variables d'environnement |
| [Sécurité](docs/securite.md) | LUX Shield, LUX Check, failles bloquées, tests |
| [Déploiement](docs/deploiement.md) | Node, Docker, Cloudflare Workers, Vercel, site statique |
| [Performance](docs/performance.md) | Mesures contre Next.js, Nuxt, Vue ; accélérations |
| [Navigateurs](docs/navigateurs.md) | Compatibilité et tests Chrome / Safari / Firefox |
| [Architecture](docs/architecture.md) | Organisation du code de LUX |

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

1. Rechargement à chaud du CSS et des îlots, écran d'erreur clair en développement
2. Cache et limites partagés (Redis, Cloudflare KV) pour plusieurs serveurs
3. Rendu en streaming, traductions (i18n), kit de composants, API de plugins

Licence MIT — TOUFATECH, Mayotte.
