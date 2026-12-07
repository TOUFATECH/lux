# Déployer un site LUX

Le même code tourne partout : le cœur de LUX ne parle que `Request` → `Response` (standard du Web).
Seule la cible du build change.

| Cible | Commande | Pour |
|---|---|---|
| **Node** (défaut) | `lux build` puis `lux start` | Ton serveur, un VPS, Docker |
| **Cloudflare Workers** | `lux build --target cloudflare` | Réseau mondial Cloudflare, coût très bas |
| **Vercel** | `lux build --target vercel` | Déploiement depuis GitHub, aperçus par branche |
| **Statique** | `lux build --target static` | Cloudflare Pages, GitHub Pages, n'importe quel hébergeur |

## Node (serveur, VPS)

```bash
lux build
LUX_SECRET=… lux start --port 3000
```

Derrière Cloudflare ou Nginx : `server.trustProxy: true` dans `lux.config.ts`.
Avec Docker : `docker compose up --build` (le `Dockerfile` est créé avec le projet, voir [installation.md](installation.md#docker)).

## Cloudflare Workers

```bash
lux build --target cloudflare     # crée .lux/cloudflare/ et wrangler.jsonc (une seule fois)
npx wrangler dev                  # test en local sur le vrai moteur de Cloudflare
npx wrangler secret put LUX_SECRET
npx wrangler deploy
```

- `wrangler.jsonc` est créé au premier build, puis jamais écrasé : tu peux y ajouter domaine, KV, D1…
- Fichiers statiques servis par Cloudflare (cache d'un an pour `/_lux/*`), pages par le Worker.
- Images : servies d'origine par défaut. Avec **Image Transformations** activé sur ta zone : `images: { loader: "cloudflare" }`.
- Les limites de débit et bannissements de LUX sont par instance : pour une protection globale, ajoute une règle **Rate Limiting** dans le tableau de bord Cloudflare.

## Vercel

Dans le projet Vercel : *Framework* = **Other**, *Build Command* = `npx lux build --target vercel`.
Vercel lit automatiquement `.vercel/output` (Build Output API v3).

Ou depuis ton poste :

```bash
lux build --target vercel
npx vercel deploy --prebuilt
```

- Pages et routes API : une fonction Node (24.x) ; fichiers statiques sur le CDN de Vercel.
- Images : optimiseur de Vercel (`/_vercel/image`), AVIF/WebP automatiques.
- Variables d'environnement (`LUX_SECRET`…) : réglages du projet Vercel.

## Site statique

```bash
lux build --target static         # crée .lux/static
```

Toutes les pages fixes et celles listées par `generateStaticParams()` deviennent des fichiers HTML,
avec `404.html`, `sitemap.xml` et `robots.txt`. Les îlots interactifs fonctionnent.
Sans serveur, pas de routes API ni d'actions de formulaire : LUX te prévient pendant le build.

## Ce qui a été testé

| Cible | Test |
|---|---|
| Node | 49 tests automatiques + Chrome et Safari (WebKit) |
| Cloudflare | Boutique complète sur `workerd` (moteur de Cloudflare) via `wrangler dev`, Chrome + Safari |
| Vercel | Boutique complète via un simulateur des règles Vercel (`test/platforms/vercel-sim.mjs`), Chrome + Safari |
| Statique | Export de la démo, îlots et liens vérifiés dans Chrome |

Pas encore testé : un vrai déploiement sur les comptes Cloudflare et Vercel (il faut tes accès).
