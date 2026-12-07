// Optimiseurs d'images des plateformes : le composant <Image> produit leurs adresses.
//   vercel     → /_vercel/image?url=…&w=…&q=…  (AVIF/WebP choisi par Vercel)
//   cloudflare → /cdn-cgi/image/width=…,quality=…,format=auto/…  (Image Transformations)
//   none       → <img> simple, image d'origine

import type { ResolvedConfig } from "../config/types.js";
import { setImageRuntime } from "./image.js";

export function useImageLoader(loader: "vercel" | "cloudflare" | "none", cfg: ResolvedConfig) {
  const q = cfg.images.quality;
  const widths = cfg.images.widths;
  if (loader === "none") return setImageRuntime({ widths, formats: [], version: () => null, url: null });
  setImageRuntime({
    widths,
    formats: [], // la plateforme choisit le meilleur format selon le navigateur
    version: () => null,
    url:
      loader === "vercel"
        ? (src, w) => `/_vercel/image?url=${encodeURIComponent(src)}&w=${w}&q=${q}`
        : (src, w) => `/cdn-cgi/image/width=${w},quality=${q},format=auto${src}`,
  });
}
