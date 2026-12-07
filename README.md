# LUX — le framework web de TOUFATECH

Framework full-stack sur le modèle de Next.js : routage par dossiers, rendu serveur, layouts, routes API, composants clients. Il est **plus léger, plus rapide et protégé par défaut**.
JavaScript **ou** TypeScript, au choix, même mélangés dans un projet.

- Environ 2 000 lignes de TypeScript commentées en français
- Une seule dépendance (esbuild)
- Node 20 ou plus récent

---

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

---

## Démarrer

```bash
npm install
npm run build          # compile LUX (src → dist)
npm test               # 23 tests automatiques, dont 13 attaques réelles
npm run audit          # failles connues des dépendances
npm run example        # lance l'appli d'exemple sur http://localhost:3000
```

Commandes :

```bash
lux dev   [dossier] [--port 3000]   # développement : recompile et recharge la page à chaque sauvegarde
lux build [dossier]                 # compilation de production dans .lux/
lux start [dossier] [--port 3000]   # sert la version compilée
lux check [dossier]                 # contrôle de sécurité du code
lux audit [dossier]                 # contrôle du code + failles connues des dépendances npm
```

---

## Structure d'un projet

```
app/
  layout.tsx              → enveloppe toutes les pages
  page.tsx                → /
  globals.css             → importé dans le layout
  not-found.tsx           → page 404
  blog/[slug]/page.tsx    → /blog/:slug
  docs/[...path]/page.tsx → /docs/* (attrape-tout)
  (site)/contact/page.tsx → /contact (les parenthèses ne comptent pas dans l'URL)
  _interne/               → dossier privé, ignoré
  api/contact/route.ts    → route API
components/
  Compteur.tsx            → "use client" en première ligne = composant interactif
public/                   → fichiers statiques (images, favicon…)
```

Les fichiers `.js`, `.jsx`, `.ts` et `.tsx` sont tous acceptés, et le JSX fonctionne aussi dans les `.js`.

### Page serveur

```tsx
import { notFound, redirect, type PageProps } from "@toufatech/lux";

export const metadata = { title: "Accueil", description: "…" };

export default async function Page({ params, searchParams }: PageProps) {
  const data = await lireLaBase();        // composant async, comme dans Next.js
  if (!data) notFound();
  return <h1>{data.titre}</h1>;
}
```

### Composant client (îlot)

```tsx
"use client";
import { signal, computed } from "@toufatech/lux";

export default function Compteur({ start = 0 }) {
  const n = signal(start);                // valeur réactive, pas de useState
  const double = computed(() => n.value * 2);
  return <button onClick={() => n.value++}>{n} (×2 = {double})</button>;
}
```

Pas de React ni de DOM virtuel. Quand un signal change, seul le texte ou l'attribut qui l'utilise est mis à jour.

### Route API

```ts
export const rateLimit = { max: 5, window: 60 };   // 5 requêtes par minute et par IP
export async function POST(req: Request) {
  const body = await req.json();
  return Response.json({ ok: true });
}
```

---

## Ce que LUX apporte en plus de Next.js

### Vitesse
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

### Formulaires
- **Actions dans la page** : `export async function action({ formData })`. Un `<form method="post">` fonctionne même sans JavaScript, et le résultat arrive dans la prop `actionData`.

### SEO
- **sitemap.xml et robots.txt générés automatiquement.** Les pages dynamiques y entrent via `generateStaticParams()`, les pages en `noindex` en sont exclues. Mettre `LUX_SITE_URL=https://ton-site.com` en production.
- **Métadonnées** comme dans Next.js : `metadata`, `generateMetadata`, modèle de titre, Open Graph, canonical.

### Développement
- **Build atomique.** Si le code a une erreur, le site reste sur la dernière version qui fonctionne.
- **Build en 0,1 à 0,2 s.** La page se recharge toute seule après chaque sauvegarde.

---

## Sécurité intégrée (LUX Shield)

Tout est actif sans rien écrire.

**Anti-bot et anti-spam**
- Champ piège invisible (honeypot) ajouté automatiquement dans chaque `<form method="post">`.
- Jeton signé (HMAC) avec l'heure d'affichage du formulaire. Un envoi en moins de 1,5 s est traité comme un robot, un jeton faux ou vieux de plus de 2 h est refusé.
- Un robot repéré reçoit une page normale, mais l'action n'est jamais exécutée : il ne sait pas qu'il a été bloqué.
- Les scanners d'attaque (sqlmap, nikto, wpscan, nuclei…) sont refusés.
- Les sondes de failles (`/wp-admin`, `/.env`, `*.php`, `/.git`…) reçoivent une 404. L'IP est bannie 1 heure après 5 tentatives en 10 minutes.
- Limite globale de 600 requêtes par minute et par IP, et de 60 envois (POST, PUT, PATCH, DELETE) par minute.
- `export const rateLimit` pour fixer une limite propre à une page ou une route.

**Failles web**
- **XSS** : tout le texte et les attributs sont échappés. Les liens `javascript:`, `vbscript:` et `data:text/html` sont neutralisés, côté serveur comme côté navigateur.
- **CSP stricte avec nonce** à chaque requête : un script injecté ne s'exécute pas. Elle se règle avec `export const csp = { "img-src": "…" }`.
- **CSRF** : les actions de formulaire vérifient l'origine et le jeton signé. Les routes API refusent les écritures venant d'un autre site, sauf avec `export const cors = true`.
- **Redirection ouverte bloquée** : `redirect()` n'accepte que les adresses du site, sauf avec `{ external: true }`.
- **Traversée de dossiers** bloquée (`../`). Les fichiers cachés (`.env`, `.git`) ne sont jamais servis.
- **Slowloris et requêtes géantes** : délais limites, URL de 8 Ko au plus, corps de 10 Mo au plus, 100 en-têtes au plus.
- **En-têtes de sécurité** : HSTS en HTTPS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP, CORP.
- **Erreurs** : aucun détail technique n'est montré en production.

### Protections pendant le développement (LUX Check)

Le build s'arrête plutôt que de publier une erreur de sécurité :
- **Clé secrète dans un composant `"use client"`** : Stripe, AWS, OpenAI, Anthropic, GitHub, Slack, SendGrid, Vercel, clés privées, et la clé Supabase `service_role` (repérée en décodant le JWT). Le JS final est aussi scanné avant publication.
- **Fichier serveur importé côté navigateur** : les fichiers `*.server.ts` et ceux qui commencent par `import "@toufatech/lux/server-only"` ne peuvent jamais finir dans le JS public.
- **Variables d'environnement** : seules celles qui commencent par `LUX_PUBLIC_` sont accessibles dans le navigateur (comme `NEXT_PUBLIC_`). `process.env.DATABASE_URL` dans un îlot fait échouer le build.
- **Fichiers sensibles dans `public/`** (`.env`, `.pem`, `.key`, base SQLite…) : le build est refusé.

Il affiche aussi des alertes, sans bloquer le build, pour :
- une requête SQL construite avec `${…}` (injection SQL) ;
- une commande système construite avec `${…}` (injection de commande) ;
- `eval()` et `new Function()` ;
- `innerHTML` ;
- `dangerouslySetInnerHTML` avec une valeur variable ;
- `cors = true` ;
- un lien `http://` non sécurisé ;
- une clé écrite en dur côté serveur ;
- un fichier `.env` absent du `.gitignore`.

Au rendu, il prévient aussi quand une prop d'îlot s'appelle `password`, `token`, `secret`… : elle partirait dans le HTML public.

**Cookies sécurisés par défaut** :
```ts
import { getCookies, setCookie } from "@toufatech/lux";
headers.append("Set-Cookie", setCookie("session", id, { maxAge: 3600 }));  // HttpOnly; Secure; SameSite=Lax
```

**Autres protections automatiques** :
- Injection d'en-tête Host bloquée (400), et liste blanche avec `LUX_ALLOWED_HOSTS`.
- Liens symboliques de `public/` qui pointent ailleurs : non servis.
- Nouveau nonce CSP à chaque réponse, même pour une page servie depuis le cache.
- `<script>` et `<style>` écrits dans le JSX reçoivent le nonce automatiquement, et leur contenu ne peut pas sortir de la balise.
- `srcdoc` bloqué ; `target="_blank"` reçoit `rel="noopener noreferrer"` automatiquement.
- `innerHTML` interdit dans les îlots.
- Les liens de déconnexion ou de suppression ne sont jamais pré-rendus.
- Mémoire bornée (limites et bannissements) même face à une attaque venant de milliers d'IP.
- Alertes au démarrage en production si `LUX_SECRET`, `LUX_SITE_URL` ou `LUX_ALLOWED_HOSTS` manquent, ou si une protection est désactivée.

**Tests d'attaque** (`test/securite.test.mjs`) :
- 20 charges XSS classiques ;
- injection d'en-tête Host ;
- fuite de fichier par lien symbolique ;
- fuites de clés au build : Stripe, Supabase `service_role`, `process.env`, fichiers `.server`, `.env` dans `public/` ;
- détection d'injection SQL et de commande ;
- cookies malveillants ;
- bannissement automatique des robots.

S'y ajoutent, en manuel : 11 variantes de traversée de dossiers, des corps de 11 Mo, un `Content-Length` menteur, 150 en-têtes, des requêtes HTTP malformées et la pollution de prototype. **Tout est bloqué.** `npm audit` : 0 faille.

### Variables d'environnement

| Variable | Rôle |
|---|---|
| `PORT`, `HOST` | Port et adresse d'écoute |
| `LUX_SITE_URL` | Adresse publique du site (sitemap, robots) |
| `LUX_SECRET` | Clé de signature des formulaires. **À définir en production** pour que les jetons restent valides après un redémarrage ou sur plusieurs serveurs |
| `LUX_ALLOWED_HOSTS` | Domaines acceptés, ex. `toufatech.com,www.toufatech.com` (conseillé en production) |
| `LUX_TRUST_PROXY=1` | Derrière Cloudflare ou Nginx : lit la vraie IP et le HTTPS. **Seulement** si le serveur n'est pas joignable directement, sinon l'IP peut être falsifiée |
| `LUX_PUBLIC_*` | Variables lisibles dans le navigateur (tout le reste reste secret) |
| `LUX_RATE_LIMIT` | Requêtes par minute et par IP (600 par défaut) |
| `LUX_PREFETCH` | `prerender` (par défaut), `prefetch` ou `off` |
| `LUX_INLINE_CSS=off` | Ne pas inclure le CSS dans la page |
| `LUX_CSP=off` / `LUX_SHIELD=off` | Désactive la CSP ou le bouclier (déconseillé) |

---

## Navigateurs compatibles

Le JavaScript des îlots est compilé pour **Safari 15+ (iPhone iOS 15 et plus récents), Firefox 78+, Chrome et Edge 88+**.
Les fonctions récentes (navigation instantanée, préchargement) sont simplement ignorées par les navigateurs qui ne les connaissent pas : la page marche normalement, juste sans l'accélération.

| Navigateur | Testé | Résultat |
|---|---|---|
| Chrome / Edge (Chromium), mobile et ordi | ✅ Playwright | Tout passe, aucune erreur JS ni CSP |
| Safari (moteur WebKit 2.52) | ✅ WebKitGTK + Selenium | Tout passe, aucune erreur JS ni CSP |
| Firefox | ⚠️ Pas encore testé en vrai (téléchargement bloqué dans l'environnement de test) | À lancer sur ton PC avec la commande ci-dessous |

Le test couvre : compteur, formulaire vers l'API, action sans JavaScript, honeypot invisible, page `.jsx`, navigation et bouton retour, page 404, affichage mobile sans débordement.

```bash
# Sur ton PC, avec le serveur d'exemple lancé :
npm run build && node bin/lux.js dev example --port 3456
pip install playwright && python3 -m playwright install
python3 test/navigateur.py                 # Chrome + Firefox + Safari (WebKit)
xvfb-run -a python3 test/webkit.py         # Linux : WebKitGTK via Selenium
```

En mode `lux dev`, les limites par route (`rateLimit`) sont relâchées pour que tu puisses tester tes formulaires à volonté. Elles s'appliquent normalement en production.

## Différences avec Next.js à connaître

- LUX génère lui-même `<html>`, `<head>` et `<body>`. Le layout racine ne rend que le contenu, et la langue se règle avec `metadata.lang` (`"fr"` par défaut).
- Côté client, on utilise des **signaux** au lieu des hooks React (`useState`, `useEffect`). Les bibliothèques React ne sont pas compatibles.
- Un composant client ne peut pas être async : seuls les composants serveur peuvent l'être.
- Les actions de page sont faites pour les formulaires rendus par le serveur. Dans un îlot, il faut appeler une route API avec `fetch`.
- Les limites de débit et le cache sont gardés en mémoire, donc propres à chaque serveur. Avec plusieurs serveurs, il faudra un Redis (voir ci-dessous).

## Prochaines étapes possibles

1. `lux create mon-site` : création d'un projet en une commande.
2. Export statique (`lux export`) pour héberger sur Cloudflare Pages ou un hébergement simple.
3. Optimisation automatique des images (WebP/AVIF, tailles adaptées) avec un composant `<Image>`.
4. Adaptateurs Vercel, Cloudflare Workers et Docker.
5. Cache et limites partagés via Redis, pour plusieurs serveurs.
6. Rendu en streaming pour les pages très lourdes.
7. Publication sur npm sous `@toufatech/lux` (le nom est libre ; `xjs` et `lux` sont déjà pris).
