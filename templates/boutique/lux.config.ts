// Réglages de la boutique. Secrets (Stripe, LUX_SECRET) : dans .env uniquement.
import { defineConfig } from "@toufatech/lux";

export default defineConfig({
  site: {
    // url: "https://ma-boutique.com",                  // pour le sitemap et robots.txt
    lang: "fr",
    // allowedHosts: ["ma-boutique.com", "localhost"],  // conseillé en production
  },
  security: {
    // Limites plus strictes pour une boutique (fraude, robots).
    writeRateLimit: { max: 30, window: 60 },
  },
  images: {
    widths: [240, 320, 480, 640, 800, 1024, 1280],
    quality: 72,
  },
});
