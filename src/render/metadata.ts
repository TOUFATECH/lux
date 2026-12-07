// Métadonnées SEO, sur le modèle de `export const metadata` de Next.js.
// Les layouts et la page sont fusionnés : la page a le dernier mot.

import { escapeAttr, escapeHtml } from "./render.js";

export interface Metadata {
  /** Titre de l'onglet. Un layout peut fournir un modèle : { template: "%s | Ma boutique", default: "Ma boutique" } */
  title?: string | { template?: string; default?: string };
  description?: string;
  keywords?: string[];
  /** Langue de la page (attribut lang de <html>). Par défaut « fr ». */
  lang?: string;
  /** URL canonique */
  canonical?: string;
  robots?: string;
  /** Icône de l'onglet, ex. "/favicon.ico" */
  icon?: string;
  themeColor?: string;
  openGraph?: { title?: string; description?: string; image?: string; url?: string; type?: string };
}

/** Fusionne les métadonnées de la racine vers la page. */
export function mergeMetadata(list: Metadata[]): Metadata & { title?: string } {
  let template: string | undefined;
  let title: string | undefined;
  const out: Metadata = {};
  for (const m of list) {
    if (!m) continue;
    const { title: t, openGraph, ...rest } = m;
    Object.assign(out, rest);
    if (openGraph) out.openGraph = { ...out.openGraph, ...openGraph };
    if (typeof t === "string") title = template ? template.replace("%s", t) : t;
    else if (t) {
      if (t.default) title = t.default;
      if (t.template) template = t.template;
    }
  }
  return { ...out, title };
}

/** Produit les balises <head> correspondantes. */
export function renderHead(m: Metadata & { title?: string }): string {
  const tags: string[] = [];
  const meta = (attr: string, key: string, value?: string) => {
    if (value) tags.push(`<meta ${attr}="${escapeAttr(key)}" content="${escapeAttr(value)}">`);
  };
  if (m.title) tags.push(`<title>${escapeHtml(m.title)}</title>`);
  meta("name", "description", m.description);
  meta("name", "keywords", m.keywords?.join(", "));
  meta("name", "robots", m.robots);
  meta("name", "theme-color", m.themeColor);
  if (m.canonical) tags.push(`<link rel="canonical" href="${escapeAttr(m.canonical)}">`);
  if (m.icon) tags.push(`<link rel="icon" href="${escapeAttr(m.icon)}">`);
  const og = m.openGraph;
  if (og || m.title) {
    meta("property", "og:title", og?.title ?? m.title);
    meta("property", "og:description", og?.description ?? m.description);
    meta("property", "og:image", og?.image);
    meta("property", "og:url", og?.url);
    meta("property", "og:type", og?.type ?? "website");
  }
  return tags.join("");
}
