// Innovation LUX : sitemap.xml et robots.txt générés à partir des routes.
// - Pages fixes : ajoutées automatiquement.
// - Pages dynamiques ([slug]) : ajoutées si elles exportent generateStaticParams().
// - Pages avec robots "noindex" : exclues.
// L'adresse du site vient de LUX_SITE_URL (ex. https://toufatech.com).

import { escapeHtml } from "../render/render.js";
import type { RouteEntry } from "../router/router.js";

type Loader = (name: string) => Promise<Record<string, any>>;

export function robotsTxt(site: string): string {
  return `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /_lux/\n\nSitemap: ${site}/sitemap.xml\n`;
}

export async function sitemapXml(site: string, routes: RouteEntry[], load: Loader): Promise<string> {
  const urls: string[] = [];
  for (const route of routes) {
    if (!route.page) continue;
    const mod = await load(route.page);
    const robots = String(mod.metadata?.robots ?? "");
    if (robots.includes("noindex")) continue;

    const isStatic = route.segments.every((s) => s.type === "static");
    if (isStatic) {
      urls.push(route.path === "/" ? "/" : route.path);
      continue;
    }
    if (typeof mod.generateStaticParams !== "function") continue;
    const list: Record<string, string | string[]>[] = await mod.generateStaticParams();
    for (const params of list) {
      const parts = route.segments.map((s) => {
        if (s.type === "static") return s.value;
        const v = params[s.name];
        return (Array.isArray(v) ? v : [String(v)]).map(encodeURIComponent).join("/");
      });
      urls.push("/" + parts.join("/"));
    }
  }
  const body = urls.map((u) => `<url><loc>${escapeHtml(site + u)}</loc></url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`;
}
