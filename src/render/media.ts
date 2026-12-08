// Vidéo, son, PDF : les bons réglages par défaut, sans y penser.
//
//   <Video src="/videos/presentation.mp4" poster="/images/affiche.jpg" width={1280} height={720} title="Présentation" />
//   <Video src="/videos/boucle.mp4" gif />                    ← remplace un GIF (10× plus léger)
//   <Audio src="/sons/podcast.mp3" title="Épisode 1" />
//   <Pdf src="/docs/catalogue.pdf" title="Catalogue 2027" />
//
// Vitesse : rien n'est téléchargé avant que le visiteur appuie sur lecture (preload="none"),
// sauf l'image d'affiche. Le serveur LUX envoie la vidéo par morceaux (lecture immédiate,
// on peut avancer où l'on veut, compatible Safari / iPhone).

import { createVNode, type VNode } from "../core/shared.js";

type Source = string | { src: string; type?: string };

const TYPES: Record<string, string> = {
  mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", ogv: "video/ogg", mov: "video/quicktime", m3u8: "application/vnd.apple.mpegurl",
  mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", flac: "audio/flac",
};
const typeOf = (src: string) => TYPES[src.split("?")[0].split(".").pop()?.toLowerCase() ?? ""];

function sources(src: Source | Source[]): VNode[] {
  // Plusieurs sources : le navigateur prend la première qu'il sait lire (mets WebM/AV1 avant MP4).
  return (Array.isArray(src) ? src : [src]).map((s) => {
    const o = typeof s === "string" ? { src: s } : s;
    return createVNode("source", { src: o.src, type: o.type ?? typeOf(o.src) });
  });
}

export interface Caption {
  src: string;
  /** Langue, ex. "fr" */
  lang: string;
  label: string;
  default?: boolean;
  kind?: "subtitles" | "captions" | "descriptions" | "chapters";
}

export interface VideoProps {
  /** Un fichier, ou plusieurs formats : [{ src: "/v.webm" }, { src: "/v.mp4" }] */
  src: Source | Source[];
  /** Image affichée avant la lecture (fortement conseillée : c'est elle qui s'affiche vite) */
  poster?: string;
  /** Largeur et hauteur : réservent la place (la page ne « saute » pas au chargement) */
  width?: number;
  height?: number;
  /** Nom lu par les lecteurs d'écran */
  title?: string;
  /** Sous-titres (.vtt) */
  captions?: Caption[];
  /** Remplace un GIF : lecture automatique, en boucle, sans son ni boutons */
  gif?: boolean;
  /** Lecture automatique (le son est alors coupé : obligatoire pour les navigateurs) */
  autoplay?: boolean;
  loop?: boolean;
  muted?: boolean;
  /** Boutons de lecture. Défaut : true (false avec gif) */
  controls?: boolean;
  /** Vidéo en haut de page : préparée tout de suite */
  priority?: boolean;
  class?: string;
  style?: string | Record<string, string | number>;
}

const firstSrc = (src: Source | Source[]) => {
  const f = Array.isArray(src) ? src[0] : src;
  return typeof f === "string" ? f : f.src;
};

export function Video(p: VideoProps): VNode {
  const auto = p.gif || p.autoplay;
  return createVNode("video", {
    width: p.width,
    height: p.height,
    poster: p.poster,
    title: p.title,
    "aria-label": p.title,
    class: p.class,
    style: p.style ?? (p.width && p.height ? { maxWidth: "100%", height: "auto", aspectRatio: `${p.width} / ${p.height}` } : { maxWidth: "100%", height: "auto" }),
    controls: p.controls ?? !p.gif,
    autoplay: auto || undefined,
    // Sans son obligatoire pour la lecture automatique (règle des navigateurs).
    muted: auto || p.muted || undefined,
    loop: p.gif || p.loop || undefined,
    // iPhone : lire dans la page, pas en plein écran forcé.
    playsinline: true,
    preload: p.priority || auto ? "metadata" : "none",
    disablepictureinpicture: p.gif || undefined,
    children: [
      ...sources(p.src),
      ...(p.captions ?? []).map((c) =>
        createVNode("track", { src: c.src, srclang: c.lang, label: c.label, kind: c.kind ?? "subtitles", default: c.default || undefined }),
      ),
      // Navigateur trop ancien : lien de téléchargement.
      createVNode("a", { href: firstSrc(p.src), children: "Télécharger la vidéo" }),
    ],
  });
}

export interface AudioProps {
  src: Source | Source[];
  /** Nom lu par les lecteurs d'écran */
  title: string;
  loop?: boolean;
  class?: string;
  style?: string | Record<string, string | number>;
}

export function Audio(p: AudioProps): VNode {
  return createVNode("audio", {
    controls: true,
    preload: "none",
    title: p.title,
    "aria-label": p.title,
    loop: p.loop || undefined,
    class: p.class,
    style: p.style,
    children: [...sources(p.src), createVNode("a", { href: firstSrc(p.src), children: "Télécharger le son" })],
  });
}

export interface PdfProps {
  /** Fichier PDF de public/ (ou de ton site) */
  src: string;
  /** Titre (accessibilité, et texte du lien de secours) */
  title: string;
  /** Hauteur de l'aperçu. Défaut : "80vh" */
  height?: string | number;
  class?: string;
}

/** Aperçu d'un PDF dans la page, avec un lien de téléchargement toujours visible
 *  (sur téléphone, beaucoup de navigateurs n'affichent pas les PDF intégrés). */
export function Pdf(p: PdfProps): VNode {
  return createVNode("figure", {
    class: p.class,
    style: { margin: 0 },
    children: [
      createVNode("iframe", {
        src: p.src,
        title: p.title,
        loading: "lazy",
        style: { width: "100%", height: typeof p.height === "number" ? `${p.height}px` : (p.height ?? "80vh"), border: 0 },
      }),
      createVNode("figcaption", { children: createVNode("a", { href: p.src, download: "", children: `Télécharger « ${p.title} » (PDF)` }) }),
    ],
  });
}
