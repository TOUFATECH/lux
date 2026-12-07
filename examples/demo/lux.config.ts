// Réglages du projet. Tout est facultatif : sans ce fichier, LUX utilise des
// valeurs sûres et rapides. Les variables d'environnement (.env) passent avant.
// ⚠️ Pas de secret ici (ce fichier part sur GitHub) : les secrets vont dans .env.
import { defineConfig } from "@toufatech/lux";

export default defineConfig({
  site: {
    url: "https://demo.toufatech.com", // sitemap, robots.txt
    lang: "fr",
    allowedHosts: ["localhost", "demo.toufatech.com"], // tout autre domaine est refusé
  },
  server: {
    port: 3000,
    trustProxy: false, // true derrière Cloudflare / Nginx
  },
  security: {
    shield: true, // anti-bot, honeypot, bannissement
    rateLimit: { max: 600, window: 60 }, // requêtes par IP et par minute
    csp: { "img-src": "'self' data: https://images.unsplash.com" }, // ajouts à la CSP
  },
  performance: {
    prefetch: "prerender", // navigation instantanée au survol des liens
    inlineCss: 10_240, // CSS inclus dans la page sous 10 Ko
  },
});
