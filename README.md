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
npm install
npm run dev        # lance la démo sur http://localhost:3000
npm test           # 41 tests : unités, intégration, sécurité, boutique de bout en bout
```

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
| [Démarrer](docs/demarrage.md) | Installation, commandes, rangement d'un projet |
| [Où ranger ses fichiers](docs/ou-ranger.md) | Pages, onglets, cookies, exemple de boutique en ligne |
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
├── examples/demo/       appli de démonstration
├── examples/boutique/   boutique en ligne complète (panier, commande, Stripe)
├── test/            unit, integration, security, browsers
├── bench/           comparatif avec Next.js
├── docs/            guides
└── scripts/         outils de compilation de LUX
```

## Feuille de route

1. `lux create mon-site` : nouveau projet en une commande
2. Cache et limites partagés (Redis, Cloudflare KV) pour plusieurs serveurs
3. Rendu en streaming

Licence MIT — TOUFATECH, Mayotte.
