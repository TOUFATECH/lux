# {{nom}}

Site créé avec [LUX](https://github.com/TOUFATECH/lux), le framework web de TOUFATECH.

## Démarrer

```bash
{{pm_run}} dev        # http://localhost:3000, rechargement automatique
```

## Commandes

| Commande | Rôle |
|---|---|
| `{{pm_run}} dev` | Développement |
| `{{pm_run}} build` | Compilation de production |
| `{{pm_run}} start` | Lancer la version compilée |
| `{{pm_x}} lux doctor` | Vérifier l'installation (Node, réglages, sécurité) |
| `{{pm_x}} lux check` | Contrôle de sécurité du code |

## Déployer

| Où | Commande |
|---|---|
| Serveur / VPS | `{{pm_run}} build` puis `{{pm_run}} start` |
| Docker | `docker compose up --build` |
| Cloudflare Workers | `{{pm_x}} lux build --target cloudflare` puis `npx wrangler deploy` |
| Vercel | Build Command : `npx lux build --target vercel` |
| Site statique | `{{pm_x}} lux build --target static` (dossier `.lux/static`) |

## Organisation

```
app/          pages (une URL = un dossier), layouts, routes API
components/   composants ("use client" = interactif)
lib/          logique ; *.server.ts = jamais envoyé au navigateur
public/       images, favicon
lux.config.ts réglages        .env  secrets (jamais sur GitHub)
```
