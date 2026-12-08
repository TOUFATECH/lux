// Composant <Image> : photos optimisées automatiquement.
//   <Image src="/images/iphone.jpg" alt="iPhone 16" width={800} height={600} />
// Produit un <picture> avec AVIF, WebP et le format d'origine, en plusieurs tailles :
// chaque écran télécharge la plus petite image qui lui suffit.
// Les images viennent de public/ ; une URL externe est affichée telle quelle.
// Fonctionne côté serveur et dans les îlots.

import { createVNode, type VNode } from "../core/shared.js";

export interface ImageProps {
  /** Chemin dans public/, ex. "/images/produit.jpg" (ou URL externe, non optimisée) */
  src: string;
  /** Texte alternatif : obligatoire (accessibilité et SEO). "" seulement pour une image décorative. */
  alt: string;
  /** Largeur d'affichage en pixels (évite que la page saute pendant le chargement) */
  width: number;
  height: number;
  /** Taille réelle à l'écran, ex. "(max-width: 768px) 100vw, 400px" */
  sizes?: string;
  /** Image importante en haut de page : chargée tout de suite, en priorité */
  priority?: boolean;
  class?: string;
  style?: string | Record<string, string | number>;
}

/** Réglages partagés par le serveur (largeurs autorisées, formats, version des fichiers). */
export interface ImageRuntime {
  widths: number[];
  /** Formats proposés en <source>. Vide : la plateforme choisit le format (Vercel, Cloudflare). */
  formats: ("avif" | "webp")[];
  version(src: string): string | null;
  /** Adresse d'une image redimensionnée (sinon : service LUX /_lux/image). null = pas d'optimisation. */
  url?: ((src: string, width: number, format: string) => string) | null;
}

const KEY = Symbol.for("lux.images");
const DEFAULT: ImageRuntime = { widths: [320, 480, 640, 768, 1024, 1280, 1600, 1920], formats: ["avif", "webp"], version: () => null };
const OPTIMIZABLE = /\.(jpe?g|png|webp|avif|tiff?|gif)$/i;

const runtime = (): ImageRuntime => (globalThis as any)[KEY] ?? DEFAULT;

/** Appelé par le serveur LUX au démarrage. */
export function setImageRuntime(r: ImageRuntime) {
  (globalThis as any)[KEY] = r;
}

export function Image(props: ImageProps): VNode {
  const { src, alt, width, height, sizes, priority, ...rest } = props;
  if (typeof alt !== "string") throw new Error(`LUX <Image> : « alt » est obligatoire (${src})`);
  const imgProps = {
    ...rest,
    alt,
    width,
    height,
    loading: priority ? "eager" : "lazy",
    decoding: "async",
    fetchpriority: priority ? "high" : undefined,
  };

  // URL externe, SVG : affichés tels quels.
  if (!src.startsWith("/") || src.startsWith("//") || !OPTIMIZABLE.test(src.split("?")[0])) {
    return createVNode("img", { ...imgProps, src });
  }

  const rt = runtime();
  if (rt.url === null) return createVNode("img", { ...imgProps, src }); // plateforme sans optimiseur
  const v = rt.version(src);
  // Jusqu'à 2× la largeur d'affichage (écrans haute densité).
  let widths = rt.widths.filter((w) => w <= width * 2);
  if (widths.length === 0) widths = [rt.widths[0]];
  // GIF animé : WebP animé (bien plus léger), sinon le GIF d'origine.
  if (/\.gif$/i.test(src.split("?")[0])) {
    if (!rt.formats.includes("webp") && rt.url === undefined) return createVNode("img", { ...imgProps, src });
    const gurl = (w: number) => (rt.url ? rt.url(src, w, "webp") : `/_lux/image?src=${encodeURIComponent(src)}&w=${w}&f=webp${v ? `&v=${v}` : ""}`);
    const gsizes = sizes ?? `(max-width: ${width}px) 100vw, ${width}px`;
    return createVNode("picture", {
      children: [
        createVNode("source", { type: "image/webp", srcset: widths.map((w) => `${gurl(w)} ${w}w`).join(", "), sizes: gsizes }),
        createVNode("img", { ...imgProps, src }),
      ],
    });
  }
  const fallback = /\.png$/i.test(src) ? "png" : "jpeg";
  const url = (w: number, f: string) =>
    rt.url ? rt.url(src, w, f) : `/_lux/image?src=${encodeURIComponent(src)}&w=${w}&f=${f}${v ? `&v=${v}` : ""}`;
  const srcset = (f: string) => widths.map((w) => `${url(w, f)} ${w}w`).join(", ");
  const finalSizes = sizes ?? `(max-width: ${width}px) 100vw, ${width}px`;
  const closest = widths.find((w) => w >= width) ?? widths[widths.length - 1];

  return createVNode("picture", {
    children: [
      ...rt.formats.map((f) => createVNode("source", { type: `image/${f}`, srcset: srcset(f), sizes: finalSizes })),
      createVNode("img", { ...imgProps, src: url(closest, fallback), srcset: srcset(fallback), sizes: finalSizes }),
    ],
  });
}
