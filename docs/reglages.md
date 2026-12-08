# Réglages

Deux fichiers, deux rôles :

| Fichier | Contenu | Versionné (GitHub) ? |
|---|---|---|
| `lux.config.ts` | Réglages du projet : domaine, sécurité, performance… | ✅ Oui |
| `.env` | **Secrets** : `LUX_SECRET`, clés d'API, base de données | ❌ **Jamais** |

**Priorité** : variable d'environnement > `lux.config.ts` > valeur par défaut.
Sans aucun réglage, LUX est déjà sûr et rapide : on ne règle que ce qu'on veut changer.

## lux.config.ts

```ts
import { defineConfig } from "@toufatech/lux";

export default defineConfig({
  site: {
    url: "https://toufatech.com",                       // sitemap, robots.txt
    lang: "fr",
    allowedHosts: ["toufatech.com", "www.toufatech.com"], // autres domaines refusés
  },
  server: {
    port: 3000,
    trustProxy: true,          // derrière Cloudflare / Nginx (sinon : false)
    maxBodySize: 10_000_000,   // taille max d'un envoi (octets)
  },
  security: {
    shield: true,                              // anti-bot, honeypot, bannissement
    rateLimit: { max: 600, window: 60 },       // requêtes / IP / minute
    writeRateLimit: { max: 60, window: 60 },   // envois / IP / minute
    banAfter: 5,                               // comportements suspects avant bannissement
    banDuration: 3600,                         // durée du bannissement (s)
    csp: { "img-src": "'self' data: https://images.unsplash.com" },
    hsts: true,
    formMinDelay: 1500,                        // ms avant l'envoi d'un formulaire (plus vite = robot)
  },
  performance: {
    prefetch: "prerender",     // "prerender" | "prefetch" | "off"
    inlineCss: 10_240,         // CSS inclus dans la page sous cette taille (0 = jamais)
    pageCacheSize: 500,        // pages max en cache mémoire
  },
  images: {
    widths: [320, 480, 640, 768, 1024, 1280, 1600, 1920],  // seules largeurs autorisées
    formats: ["avif", "webp"],
    quality: 75,
  },
  build: {
    browsers: ["es2020", "safari15", "firefox78", "chrome88", "edge88"],
    sourcemap: false,
  },
  redirects: [
    { from: "/ancien-blog/:slug", to: "/blog/:slug", permanent: true },  // 308, mémorisée par Google
    { from: "/promo", to: "/produits?promo=1" },                          // 307, temporaire
  ],
  headers: [
    { path: "/api/public/*", headers: { "Access-Control-Allow-Origin": "*" } },
  ],
});
```

## Redirections et en-têtes

- `:nom` reprend un morceau d'adresse, `*` tout le reste : `{ from: "/docs/*", to: "/guide/*" }`.
- Les paramètres `?…` de l'adresse d'origine sont conservés (sauf si `to` en contient déjà).
- Les adresses sont comparées **normalisées** (`//docs`, `/Docs`, `/x/../docs` comptent comme `/docs`).

`defineConfig` donne l'autocomplétion. Une valeur incohérente (URL sans `https://`, port hors limites…) arrête LUX avec un message clair.

## Fichiers .env

Lus automatiquement, du plus précis au plus général (le premier trouvé gagne) :

1. `.env.production.local` / `.env.development.local`
2. `.env.local`
3. `.env.production` / `.env.development`
4. `.env`

Une vraie variable d'environnement (définie par l'hébergeur) passe toujours avant les fichiers.
Copie `.env.example` en `.env` pour démarrer.

## Variables d'environnement

| Variable | Remplace | Rôle |
|---|---|---|
| `LUX_SECRET` | — | Clé de signature des formulaires, cookies signés et sessions (32+ caractères). **Obligatoire en production** |
| `LUX_SITE_URL` | `site.url` | Adresse publique |
| `LUX_ALLOWED_HOSTS` | `site.allowedHosts` | Domaines acceptés, séparés par des virgules |
| `PORT`, `HOST` | `server.port`, `server.host` | Écoute |
| `LUX_TRUST_PROXY=1` | `server.trustProxy` | Derrière un proxy. **Seulement** si le serveur n'est pas joignable directement |
| `LUX_RATE_LIMIT` | `security.rateLimit.max` | Requêtes / IP / minute |
| `LUX_PREFETCH` | `performance.prefetch` | `prerender`, `prefetch` ou `off` |
| `LUX_INLINE_CSS=off` | `performance.inlineCss` | Ne jamais inclure le CSS dans la page |
| `LUX_SHIELD=off` | `security.shield` | Désactive le bouclier (déconseillé) |
| `LUX_CSP=off` | `security.csp` | Désactive la CSP (déconseillé) |
| `LUX_PUBLIC_*` | — | Variables lisibles dans le navigateur |

Générer un secret :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Réglages par page

Certains réglages se font directement dans une page ou une route : `cache`, `rateLimit`, `csp`, `cors`. Voir [Pages et adresses](pages.md) et la [référence](reference.md).

## En production

Au démarrage (`lux start`), LUX affiche une alerte si `LUX_SECRET`, `site.url` ou `site.allowedHosts` manquent, ou si une protection est désactivée.
