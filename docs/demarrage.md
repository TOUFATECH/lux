# Démarrer

## Prérequis

- Node.js **20.12 ou plus récent** (`node -v`)
- Un éditeur avec TypeScript (VS Code conseillé). JavaScript pur marche aussi.

## Lancer la démo

```bash
npm install
npm run dev            # compile LUX puis lance examples/demo sur http://localhost:3000
```

## Commandes

| Commande | Rôle |
|---|---|
| `lux dev [dossier] [--port 3000]` | Développement : recompile et recharge la page à chaque sauvegarde (≈ 50 ms) |
| `lux build [dossier]` | Compilation de production dans `.lux/` (contrôle de sécurité inclus) |
| `lux start [dossier] [--port 3000]` | Sert la version compilée |
| `lux check [dossier]` | Contrôle de sécurité du code |
| `lux audit [dossier]` | Contrôle du code + failles connues des dépendances npm |

## Organisation d'un projet LUX

```
mon-site/
├── app/                    ← les pages (une URL = un dossier)
│   ├── layout.tsx          ← enveloppe commune (en-tête, pied de page)
│   ├── page.tsx            ← /
│   ├── globals.css
│   ├── not-found.tsx       ← page 404
│   ├── (site)/             ← groupe : rangement sans effet sur l'URL
│   │   └── contact/page.tsx    ← /contact
│   ├── blog/[slug]/page.tsx    ← /blog/:slug
│   └── api/contact/route.ts    ← route API
├── components/             ← composants (avec "use client" = interactifs)
├── lib/                    ← code métier : *.server.ts = jamais envoyé au navigateur
├── public/                 ← images, favicon, fichiers servis tels quels
├── lux.config.ts           ← réglages du projet (versionné)
├── .env                    ← secrets (JAMAIS versionné)
├── .env.example            ← modèle des variables à remplir (versionné)
└── tsconfig.json
```

Règles de rangement conseillées :
- **`app/`** ne contient que des pages, layouts et routes : la logique va dans `lib/`.
- **`lib/*.server.ts`** pour tout ce qui touche à la base, aux clés, aux e-mails : le build refuse de l'envoyer au navigateur.
- **`components/`** pour l'affichage réutilisable ; un fichier = un composant.
- Les **secrets** dans `.env`, les **réglages** dans `lux.config.ts`.

Suite : [routage](routage.md) · [composants](composants.md) · [réglages](reglages.md) · [sécurité](securite.md)
