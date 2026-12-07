# Journal des versions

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
