# Installer LUX

Même principe que Next.js : une seule commande crée le projet, installe tout et prépare Git, Docker et les secrets.

## Ce qu'il faut

| | Version | Rôle |
|---|---|---|
| **Node.js** | **22 minimum, 26 LTS conseillé** (24 marche aussi) | Fait tourner LUX |
| npm | fourni avec Node.js | Installe les paquets (pnpm, yarn ou bun marchent aussi) |
| Git | facultatif | Dépôt créé automatiquement s'il est présent |
| Docker | facultatif | Pour lancer le site dans un conteneur |

Node.js 20 n'est plus maintenu depuis mars 2026 : LUX le refuse avec un message clair.

**Dépendances installées dans le projet** (automatique) :

| Paquet | Rôle |
|---|---|
| `@toufatech/lux` | Le framework (commande `lux`) |
| `esbuild` | Compilation ultra-rapide (installé avec LUX) |
| `sharp` | Images AVIF/WebP (installé avec LUX, facultatif) |
| `typescript`, `@types/node` | Seulement pour un projet TypeScript (vérification des types dans l'éditeur) |

Rien d'autre : pas de React, pas de Vue, pas de Webpack.

## Créer un projet

```bash
npm create @toufatech/lux@latest mon-site
pnpm create @toufatech/lux mon-site
yarn create @toufatech/lux mon-site
bun create @toufatech/lux mon-site
```

Trois questions : nom, modèle, TypeScript ou JavaScript. Puis :

```bash
cd mon-site
npm run dev          # http://localhost:3000
```

Sans questions (scripts, CI) :

```bash
npm create @toufatech/lux@latest mon-site -- --template vitrine --ts --yes
```

| Option | Rôle |
|---|---|
| `--template vide\|vitrine\|boutique` | Modèle de départ |
| `--ts` / `--js` | TypeScript (défaut) ou JavaScript |
| `--pm npm\|pnpm\|yarn\|bun` | Gestionnaire (défaut : celui qui lance la commande) |
| `--no-install` | Ne pas installer les dépendances |
| `--no-git` | Ne pas créer de dépôt Git |
| `--yes` | Aucune question |

### Les modèles

| Modèle | Contenu |
|---|---|
| **vide** | Une page, un composant interactif, la page 404 |
| **vitrine** | Accueil, services, contact protégé contre les robots, mentions légales — 0 Ko de JavaScript |
| **boutique** | Catalogue, fiches produit, panier, livraison, paiement Stripe (mode démo sans clé), pages légales |

### Ce que contient un projet créé

```
mon-site/
├── app/              pages
├── components/       composants
├── lib/              logique (*.server = jamais envoyé au navigateur)
├── public/           images, favicon
├── lux.config.ts     réglages (sans secrets)
├── .env              secrets de développement (LUX_SECRET aléatoire déjà généré, jamais sur Git)
├── .env.example      modèle à remplir pour la production
├── Dockerfile        image de production
├── compose.yaml      docker compose up --build
├── .gitignore  .dockerignore
└── README.md         commandes du projet
```

## Par système

### Windows

1. Node.js : `winget install OpenJS.NodeJS.LTS` dans PowerShell (ou l'installeur sur nodejs.org), puis rouvre PowerShell.
2. `npm create @toufatech/lux@latest mon-site`

Ou tout en une commande (vérifie Node, propose de l'installer, crée le projet) :

```powershell
irm https://raw.githubusercontent.com/TOUFATECH/lux/main/install/install.ps1 | iex
```

### macOS

```bash
brew install node@26          # ou l'installeur sur nodejs.org
npm create @toufatech/lux@latest mon-site
```

### Linux

```bash
curl -fsSL https://fnm.vercel.app/install | bash && fnm install 26
npm create @toufatech/lux@latest mon-site
```

### Script tout-en-un (macOS et Linux)

```bash
curl -fsSL https://raw.githubusercontent.com/TOUFATECH/lux/main/install/install.sh | bash -s -- mon-site
```

Il vérifie Node.js, propose de l'installer s'il manque (jamais sans ton accord), puis crée le projet.

## Docker

Chaque projet créé a son `Dockerfile` (adapté à npm, pnpm, yarn ou bun) :

```bash
docker compose up --build      # http://localhost:3000, secrets lus dans .env
```

ou

```bash
docker build -t mon-site .
docker run -p 3000:3000 --env-file .env mon-site
```

- Image Node 26 Alpine en 3 étapes : seules les dépendances de production vont dans l'image finale.
- Le site tourne sans droits administrateur (utilisateur `lux`).
- Vérification de santé intégrée : `/_lux/health` (Docker redémarre le conteneur s'il ne répond plus).
- `.env`, `node_modules` et `.git` ne sont jamais copiés dans l'image (`.dockerignore`).

## Vérifier l'installation

```bash
npx lux doctor
```

Contrôle Node.js, dépendances, réglages, `LUX_SECRET`, port libre et `.env` ignoré par Git, avec la commande pour corriger chaque problème.

## Ajouter LUX à un dossier existant

```bash
npm install @toufatech/lux
mkdir app && echo 'export default () => <h1>Bonjour</h1>' > app/page.jsx
npx lux dev
```

## Ce qui a été testé

| Test | Résultat |
|---|---|
| 3 modèles × TypeScript et JavaScript (tests automatiques) | ✓ créés, compilés, en ligne |
| npm, pnpm 10 et 12, yarn, bun | ✓ installation, build, démarrage |
| Vérification des types des projets TypeScript créés | ✓ |
| Boutique créée : achat complet dans Chrome (mobile + ordi) et Safari (WebKit) | ✓ |
| Vitrine créée : formulaire de contact (erreur puis envoi) dans Chrome | ✓ |
| Script `install.sh` (Linux) : avec Node, et sans Node (message clair) | ✓ |
| Étapes du Dockerfile reproduites hors Docker, utilisateur sans droits | ✓ |
| **Pas testé** : `docker build` réel (Docker Hub bloqué ici), `install.ps1` (pas de PowerShell ici), Windows et macOS réels, publication npm | À faire sur ton PC |
