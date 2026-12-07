# Comparatif LUX / Next.js / Nuxt / Vue

Même page dans les deux frameworks : layout, CSS, liste rendue côté serveur, compteur interactif.

```
bench/
├── apps/lux/            la page en LUX
├── apps/next/           la même page en Next.js 16.5
├── apps/nuxt/           la même page en Nuxt 4.7 (Vue)
├── apps/vue/            la même page en Vue 3.5 seul (Vite, sans serveur)
├── run.mjs              débit serveur (autocannon)
└── scripts/navigateur.py chargement navigateur (Playwright, mobile 4G simulé)
```

```bash
cd bench/apps/next && npm install && cd ../../..   # une fois
npm run bench                                       # débit serveur

# Chargement navigateur (les deux serveurs lancés sur 3500 et 3501) :
python3 bench/scripts/navigateur.py
```

Résultats : [docs/performance.md](../docs/performance.md)
