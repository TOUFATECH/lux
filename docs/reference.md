# Référence complète

Tout ce que LUX propose, sur une seule page.

## Fichiers spéciaux (dossier `app/`)

| Fichier | Rôle | Page du guide |
|---|---|---|
| `page.tsx` | Page de l'adresse du dossier | [Pages](pages.md) |
| `layout.tsx` | Mise en page des pages du dossier et sous-dossiers | [Pages](pages.md) |
| `route.ts` | Route API (`GET`, `POST`…) | [Routes API](routes-api.md) |
| `not-found.tsx` | Page 404 (racine de `app/`) | [Pages](pages.md) |
| `error.tsx` | Page affichée si une page du dossier plante | [Pages](pages.md) |
| `middleware.ts` | Contrôle avant chaque page et route API (racine de `app/`) | [Connexion](connexion.md) |
| `[nom]/` | Morceau d'adresse variable → `params.nom` | [Pages](pages.md) |
| `[...nom]/` | Tout le reste de l'adresse → `params.nom` (tableau) | [Pages](pages.md) |
| `(groupe)/` | Range sans changer l'adresse | [Pages](pages.md) |
| `_prive/` | Ignoré par le routage | [Pages](pages.md) |

Autres dossiers et fichiers du projet :

| Chemin | Rôle |
|---|---|
| `components/` | Composants (`"use client"` en tête = interactif) |
| `lib/` | Logique ; `*.server.ts` = jamais envoyé au navigateur |
| `public/` | Fichiers servis tels quels (`public/logo.png` → `/logo.png`) |
| `lux.config.ts` | Réglages ([Réglages](reglages.md)) |
| `.env` | Secrets (jamais sur GitHub) |
| `postcss.config.mjs` | Facultatif : PostCSS / Tailwind ([Styles](styles.md)) |

## Exports d'une page

| Export | Type | Rôle |
|---|---|---|
| `default` | composant (peut être `async`) | Contenu de la page |
| `metadata` | `Metadata` | Titre, description, Open Graph, icône, `robots`, `canonical`… |
| `generateMetadata(args)` | fonction `async` | Métadonnées calculées |
| `generateStaticParams()` | fonction | Adresses dynamiques à connaître (sitemap, export statique) |
| `action(args)` | fonction `async` | Traitement d'un `<form method="post">` |
| `cache` | `number` ou `{ ttl, stale?, tags? }` | Page gardée en mémoire |
| `rateLimit` | `{ max, window }` | Limite d'envois par visiteur |
| `csp` | `Record<string, string>` | Ajouts à la politique de sécurité |

## Exports d'une route API

| Export | Rôle |
|---|---|
| `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS` | `(request, { params }) => Response` |
| `rateLimit` | Limite d'appels par visiteur |
| `cors = true` | Autorise les écritures depuis d'autres sites (API publique) |

## Exports de `middleware.ts`

| Export | Rôle |
|---|---|
| `default` | `({ request, url, pathname, ip, cookies }) => Response \| void` |
| `matcher` | Facultatif : `["/admin/*", "/compte/:id"]` |

## `import … from "@toufatech/lux"`

| Nom | Où | Rôle |
|---|---|---|
| `defineConfig` | `lux.config.ts` | Autocomplétion des réglages |
| `signal`, `computed`, `effect`, `batch` | îlots (et serveur) | Réactivité |
| `For`, `Show` | partout | Listes à clés, conditions |
| `Image` | partout | Image optimisée |
| `Video`, `Audio`, `Pdf` | partout | Médias |
| `notFound()` | serveur | Affiche la page 404 |
| `redirect(url, statut?, { external? })` | serveur | Redirige (303 après un formulaire) |
| Types | — | `PageProps`, `LayoutProps`, `ActionArgs`, `ErrorPageProps`, `MiddlewareArgs`, `Metadata`, `RateLimit`, `Signal` |

## Outils serveur (jamais dans un îlot)

| Import | Contenu |
|---|---|
| `@toufatech/lux/cookies` | `cookies(request)`, `CookieJar` (`get`, `set`, `delete`, `setSigned`, `getSigned`, `setEncrypted`, `getEncrypted`, `apply`), `parseCookies` |
| `@toufatech/lux/auth` | `hashPassword`, `verifyPassword`, `needsRehash`, `startSession`, `getSession`, `endSession`, `requireSession`, `safeReturnTo` |
| `@toufatech/lux/files` | `readUpload`, `download`, `detectType`, `safeFileName`, `parseSize`, `formatSize` |
| `@toufatech/lux/cache` | `revalidateTag`, `revalidatePath`, `revalidateAll` |
| `@toufatech/lux/corail` | `compilerCorail`, `moduleCorail`, `typesCorail`, `contraste` (le compilateur Corail, pour les outils) |
| `@toufatech/lux/server-only` | `import "@toufatech/lux/server-only"` en tête d'un fichier = interdit dans le navigateur |

Importer un de ces outils dans un composant `"use client"` arrête le build avec un message clair.

## Attributs JSX propres à LUX

| Attribut | Sur | Rôle |
|---|---|---|
| `lux-load` | un îlot | Quand charger son JavaScript : `visible`, `idle`, `eager`, `media:(…)`, `none` |
| `lux-delay` | `<form>` | Délai minimal anti-robot en ms (`0` pour un bouton en un clic) |
| `model` | `<input>`, `<textarea>`, `<select>` | Liaison avec un signal dans les deux sens |
| `ref` | élément | Reçoit l'élément DOM (fonction ou signal) |

## Commandes

| Commande | Rôle |
|---|---|
| `npm create @toufatech/lux@latest [nom]` | Crée un projet (`--js`, `--pm pnpm`, `--no-install`, `--no-git`, `--yes`) |
| `lux create [nom]` | Même chose depuis une installation de LUX |
| `lux dev [dossier] [--port 3000]` | Développement : recompile, recharge, affiche les erreurs |
| `lux build [dossier] [--target node\|cloudflare\|vercel\|static]` | Compilation de production |
| `lux start [dossier] [--port 3000]` | Sert la version compilée |
| `lux check [dossier]` | Contrôle de sécurité du code |
| `lux audit [dossier]` | `lux check` + failles connues des dépendances |
| `lux doctor [dossier]` | Vérifie Node, dépendances, réglages, secret, port |
| `lux --version` | Version |

## Réglages (`lux.config.ts`)

| Clé | Défaut | Rôle |
|---|---|---|
| `site.url` | — | Adresse publique (sitemap, robots) |
| `site.lang` | `"fr"` | Langue des pages |
| `site.allowedHosts` | tous | Domaines acceptés |
| `server.port`, `server.host` | `3000`, tous | Écoute |
| `server.trustProxy` | `false` | Derrière Cloudflare / Nginx |
| `server.maxBodySize` | 10 Mo | Taille max d'un envoi |
| `security.shield` | `true` | Bouclier anti-robot |
| `security.rateLimit` | 600 / 60 s | Requêtes par visiteur |
| `security.writeRateLimit` | 60 / 60 s | Envois par visiteur |
| `security.banAfter`, `banDuration` | 5, 3600 s | Bannissement des robots |
| `security.csp` | stricte | Ajouts, ou `false` (déconseillé) |
| `security.hsts` | `true` | Forcer HTTPS |
| `security.formMinDelay` | 1500 ms | Délai minimal d'un formulaire |
| `performance.prefetch` | `"prerender"` | Préparation de la page suivante |
| `performance.inlineCss` | 10 240 | CSS écrit dans la page sous cette taille |
| `performance.pageCacheSize` | 500 | Pages en mémoire au maximum |
| `images.widths`, `formats`, `quality`, `loader` | — | Optimisation des images |
| `redirects` | `[]` | `{ from, to, permanent? }` |
| `headers` | `[]` | `{ path, headers }` |
| `build.browsers`, `build.sourcemap` | — | Navigateurs visés, cartes de sources |

Variables d'environnement : voir [Réglages](reglages.md).

## En-têtes de réponse utiles

| En-tête | Valeurs |
|---|---|
| `X-Lux-Cache` | `MISS`, `HIT`, `STALE`, `BYPASS` |
| `Content-Security-Policy` | Nouveau nonce à chaque réponse |
| `/_lux/health` | Répond `ok` (Docker, sondes d'hébergeur) |
