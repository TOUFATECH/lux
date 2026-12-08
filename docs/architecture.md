# Architecture du code de LUX

Pour comprendre ou modifier le framework. Chaque dossier de `src/` a **un seul rôle**.

```
src/
├── index.ts            API publique (ce que l'appli importe)
├── core/               Briques de base, sans dépendance
│   ├── shared.ts         types et marqueurs (VNode, Signal…)
│   ├── signals.ts        réactivité : signal, computed, effect, batch
│   ├── control.ts        <For> (liste à clés) et <Show>
│   ├── jsx-runtime.ts    le JSX crée des objets
│   └── jsx-types.ts      types JSX pour l'éditeur
├── config/             Réglages
│   ├── types.ts          LuxConfig, defineConfig (aucune dépendance)
│   ├── config.ts         valeurs par défaut, fusion, vérification
│   └── load.ts           lecture de lux.config.ts et des .env
├── router/             Routage
│   ├── router.ts         app/ → routes, recherche d'une URL
│   ├── navigation.ts     notFound(), redirect()
│   └── patterns.ts       motifs d'adresse (/blog/:slug, /docs/*), adresse normalisée
├── render/             Rendu HTML
│   ├── render.ts         JSX → HTML, îlots, rendu parallèle
│   ├── image.ts          composant <Image>
│   ├── image-loaders.ts  optimiseurs d'images Vercel / Cloudflare
│   ├── media.ts          <Video>, <Audio>, <Pdf>
│   └── metadata.ts       balises SEO du <head>
├── server/             Serveur
│   ├── app.ts            CŒUR : Request → Response, sans disque ni http (Node, Vercel, Cloudflare)
│   ├── server.ts         adaptateur Node (fichiers, images, rechargement dev)
│   ├── node-io.ts        passerelle requête/réponse Node ⇄ cœur (aussi pour Vercel)
│   ├── http.ts           lecture du corps, Request standard
│   ├── static.ts         fichiers statiques (public/, /_lux/)
│   ├── document.ts       document HTML complet (CSS, préchargements, navigation instantanée)
│   ├── page-cache.ts     cache des pages (ttl, stale, étiquettes)
│   ├── images.ts         optimisation des images (/_lux/image)
│   └── seo.ts            sitemap.xml, robots.txt
├── security/           Sécurité
│   ├── headers.ts        en-têtes HTTP, CSP, contrôle du Host
│   ├── shield.ts         anti-bot, honeypot, jeton de formulaire, bannissement
│   ├── rate-limit.ts     limiteur de débit
│   ├── origin.ts         IP, HTTPS, même site (anti-CSRF)
│   ├── url.ts            blocage des liens javascript:
│   ├── check.ts          LUX Check : secrets, injections
│   └── server-only.ts    marqueur « serveur seulement »
├── build/              Compilation
│   ├── build.ts          étapes du build (atomique)
│   ├── plugins.ts        plugins esbuild (use client, garde-fous)
│   ├── css.ts            Sass, LESS, PostCSS, images et polices du CSS
│   ├── targets.ts        cibles de déploiement : cloudflare, vercel, static
│   └── manifest.ts       contrat entre le build et le serveur
├── tools/              Outils pour l'appli (serveur seulement)
│   ├── secret.ts         clés dérivées de LUX_SECRET (HKDF)
│   ├── cookies.ts        @toufatech/lux/cookies : cookies sûrs, signés, chiffrés
│   ├── auth.ts           @toufatech/lux/auth : mots de passe scrypt, sessions
│   ├── files.ts          @toufatech/lux/files : envois vérifiés, téléchargements
│   └── cache.ts          @toufatech/lux/cache : revalidateTag, revalidatePath
├── cli/
│   ├── cli.ts            commandes lux dev/build/start/check/audit/doctor
│   └── doctor.ts         lux doctor : vérification de l'installation
└── client/             Code envoyé au navigateur
    ├── boot.ts           démarre les îlots au bon moment
    ├── dom.ts            JSX → vrai DOM, mises à jour fines
    ├── index.ts          API côté navigateur
    └── jsx-runtime.ts
```

**Dépendances entre dossiers** (une flèche = « utilise ») :

```
cli → build, server, config, security
server → render, router, security, config, build/manifest
build → router, security/check, config
config/load → build/plugins (pour compiler lux.config.ts)
render → core, security/url
client → core, security/url
core → (rien)
```

## Trajet d'une requête

1. **Contrôles** (`server.ts` + `security/`) : en-têtes de sécurité, longueur d'URL, méthode, Host, bouclier anti-bot
2. **`/_lux/image`** : images optimisées (`images.ts`) ; **`/_lux/…`** : fichiers compilés, cache d'un an (`static.ts`)
3. **`public/…`** : fichiers statiques (`static.ts`)
4. **`robots.txt`, `sitemap.xml`** : générés (`seo.ts`)
5. **Route API** : `Request` → `Response` (anti-CSRF, limite de débit)
6. **Page** : GET → rendu (`render.ts` + `document.ts`) ; POST → action (jeton, honeypot)
7. **Sinon** : page 404

## Étapes du build

0. **LUX Check** : secrets, fichiers sensibles → arrêt si erreur
1. **Serveur** : pages, layouts, routes → `.lux/server/`
2. **CSS** : copié avec empreinte → `.lux/client/css/`
3. **Navigateur** : îlots + démarrage → `.lux/client/` (garde-fous : fichiers `.server`, variables privées, secrets)
4. **Finitions** : pré-compression Brotli/gzip, `manifest.json`

Tout est produit dans `.lux-next/`, puis remplace `.lux/` d'un coup : une erreur ne casse jamais la version en ligne.

## Tests

```
test/
├── helpers.mjs        outils partagés (copie de la démo, serveur de test)
├── unit/              une brique isolée (signaux, rendu, routeur, réglages)
├── integration/       serveur, build, images, requête, achat de bout en bout
├── fixtures/          sites de test internes (démo, boutique) : jamais installés
├── security/          attaques réelles (XSS, Host, secrets, bannissement…)
└── browsers/          vrais navigateurs (Chrome, Firefox, Safari/WebKit)
```

```bash
npm test               # tous les tests Node
npm run test:unit      # seulement les briques
npm run test:security  # seulement les attaques
npm run test:browsers  # navigateurs (serveur de démo lancé)
```

## Autour du code source

```
packages/create-lux/   npm create @toufatech/lux : crée un projet (sans dépendance)
templates/             projet de départ : commun (Docker, .env…) + base (accueil, 404)
scripts/templates.mjs  prépare les modèles TS et JS (types effacés, commentaires gardés)
install/               install.sh (macOS, Linux) et install.ps1 (Windows)
```
