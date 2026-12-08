# Sécurité

## LUX Shield (protection automatique)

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

## Protections pendant le développement (LUX Check)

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

**Cookies** : LUX n'en dépose **aucun** de lui-même (l'anti-spam passe par des champs cachés). Les outils facultatifs `@toufatech/lux/cookies` posent vos cookies avec `HttpOnly; Secure; SameSite=Lax` par défaut, et savent les signer ou les chiffrer ([Cookies et connexion](connexion.md)).

**Comptes** : mots de passe en scrypt (paramètres OWASP) avec sel, comparaison en temps constant ; sessions en cookie chiffré AES-256-GCM (illisibles et infalsifiables) ; adresse de retour après connexion protégée contre les redirections vers un autre site.

**Middleware sans contournement** : `app/middleware.ts` s'exécute avant chaque page, action et route API, et son `matcher` est comparé à l'adresse normalisée. Testé contre `//admin`, `/%61dmin`, `/admin/./`, `/x/../admin`. (Next.js a corrigé plusieurs failles de contournement de son middleware en 2025-2026.)

**Fichiers envoyés** : vrai type lu dans le contenu (un faux JPEG contenant un script est refusé), texte contenant du HTML ou du SVG refusé, nom aléatoire pour l'enregistrement, taille limitée. Les téléchargements sont servis avec `nosniff` et une CSP en bac à sable.

**SVG** : un SVG de `public/` ouvert directement est servi en bac à sable (son éventuel script ne s'exécute pas), sur Node, Vercel et Cloudflare.

**Erreurs** : la page `error.tsx` ne reçoit en production qu'un message générique et une référence ; le détail reste dans les journaux du serveur.

**Après un formulaire** : `redirect()` répond 303, le navigateur ne renvoie jamais le formulaire une deuxième fois.

**Cache et données personnelles** : une page en cache qui lit la requête (cookies, en-têtes), ou dont le layout la lit, est signalée par LUX Check ; et si ça arrive quand même, LUX **n'enregistre pas** cette réponse en cache (en-tête `X-Lux-Cache: BYPASS`). Un client ne voit jamais la page d'un autre.

**Images (`/_lux/image`)** : fichiers de `public/` uniquement (pas d'attaque SSRF), largeurs et formats de la liste uniquement (pas de saturation du serveur), 50 mégapixels maximum, 2 conversions simultanées.

**Formulaires en un clic** : `lux-delay={0}` retire le délai minimal ; la valeur est signée dans le jeton (un robot ne peut pas la changer) et le champ piège reste actif.

**Autres protections automatiques** :
- Injection d'en-tête Host bloquée (400), et liste blanche avec `site.allowedHosts` (ou `LUX_ALLOWED_HOSTS`).
- Liens symboliques de `public/` qui pointent ailleurs : non servis.
- Nouveau nonce CSP à chaque réponse, même pour une page servie depuis le cache.
- `<script>` et `<style>` écrits dans le JSX reçoivent le nonce automatiquement, et leur contenu ne peut pas sortir de la balise.
- `srcdoc` bloqué ; `target="_blank"` reçoit `rel="noopener noreferrer"` automatiquement.
- `innerHTML` interdit dans les îlots.
- Les liens de déconnexion ou de suppression ne sont jamais pré-rendus.
- Mémoire bornée (limites et bannissements) même face à une attaque venant de milliers d'IP.
- Alertes au démarrage en production si `LUX_SECRET`, `site.url` ou `site.allowedHosts` manquent, ou si une protection est désactivée.

**Tests d'attaque** (dossier `test/security/`) :
- 20 charges XSS classiques ;
- injection d'en-tête Host ;
- fuite de fichier par lien symbolique ;
- fuites de clés au build : Stripe, Supabase `service_role`, `process.env`, fichiers `.server`, `.env` dans `public/` ;
- détection d'injection SQL et de commande ;
- bannissement automatique des robots.

S'y ajoutent, en manuel : 11 variantes de traversée de dossiers, des corps de 11 Mo, un `Content-Length` menteur, 150 en-têtes, des requêtes HTTP malformées et la pollution de prototype. **Tout est bloqué.** `npm audit` : 0 faille.

## Lancer les tests de sécurité

```bash
npm run test:security   # attaques automatisées
npx lux check           # sécurité du code de ton appli
npx lux audit           # + failles connues des dépendances
```

Avant une mise en ligne client : pentest OWASP ZAP sur le site déployé.
