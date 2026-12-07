// Réglages de la boutique. Secrets (Stripe, LUX_SECRET) : dans .env uniquement.
import { defineConfig } from "@toufatech/lux";

export default defineConfig({
  site: {
    url: "https://boutique.toufatech.com",
    lang: "fr",
    allowedHosts: ["localhost", "boutique.toufatech.com"],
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
