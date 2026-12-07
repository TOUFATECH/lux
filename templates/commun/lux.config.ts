// Réglages du projet (tout est facultatif : LUX est sûr et rapide par défaut).
// ⚠️ Pas de secret ici : ce fichier part sur GitHub. Les secrets vont dans .env.
import { defineConfig } from "@toufatech/lux";

export default defineConfig({
  site: {
    // url: "https://mon-site.com",                  // pour le sitemap et robots.txt
    lang: "fr",
    // allowedHosts: ["mon-site.com", "localhost"],  // conseillé en production
  },
});
