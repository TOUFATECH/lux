# Journal des versions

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
