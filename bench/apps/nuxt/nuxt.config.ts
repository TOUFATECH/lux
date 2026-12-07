export default defineNuxtConfig({
  compatibilityDate: "2026-12-01",
  css: ["~/assets/globals.css"],
  devtools: { enabled: false },
  telemetry: false,
  nitro: { compressPublicAssets: true },
  app: { head: { htmlAttrs: { lang: "fr" }, titleTemplate: "%s | LUX", meta: [{ name: "description", content: "Appli d'exemple." }] } },
});
