// Assemblage du document HTML complet : <head> (SEO, CSS, préchargements,
// navigation instantanée) + <body>.

import type { Manifest } from "../build/manifest.js";
import type { ResolvedConfig } from "../config/types.js";
import { renderHead, type mergeMetadata } from "../render/metadata.js";
import { escapeAttr } from "../render/render.js";

type Meta = ReturnType<typeof mergeMetadata>;

// Liens jamais pré-rendus : ceux qui déclenchent une action (déconnexion, suppression…).
const NO_PRERENDER =
  "[rel~=nofollow], [data-no-prefetch], [download], a[href*=logout i], a[href*=deconnexion i], " +
  "a[href*=signout i], a[href*=sign-out i], a[href*=supprimer i], a[href*=delete i]";

const DEV_RELOAD = `new EventSource("/_lux/reload").onmessage=function(e){if(e.data!=="css")return location.reload();fetch(location.href,{headers:{accept:"text/html"}}).then(function(r){return r.text()}).then(function(h){var d=new DOMParser().parseFromString(h,"text/html"),s='style,link[rel="stylesheet"]';document.head.querySelectorAll(s).forEach(function(n){n.remove()});d.head.querySelectorAll(s).forEach(function(n){document.head.appendChild(n)})})}`;

export class DocumentBuilder {
  private rulesJson: string | null = null;

  constructor(
    private getManifest: () => Manifest,
    private cfg: ResolvedConfig,
    private dev: boolean,
  ) {}

  /** Rien à vider : le CSS vient du manifeste, rechargé avec lui. */
  reset() {}

  /** Contenu d'un CSS (stocké dans le manifeste au build ; Infinity = trop gros pour être inclus). */
  private readCss(href: string): string {
    return this.getManifest().cssText?.[href] ?? "";
  }

  private cssSize(href: string): number {
    const t = this.getManifest().cssText?.[href];
    return t === undefined ? Infinity : t.length;
  }

  /** CSS d'une page : ceux de ses layouts puis le sien. */
  cssFor(names: string[]): string[] {
    const m = this.getManifest();
    return names.flatMap((n) => m.css[n] ?? []);
  }

  /** Vitesse : un petit CSS est inclus dans la page (un aller-retour réseau en moins). */
  shouldInline(css: string[]): boolean {
    const limit = this.cfg.performance.inlineCss;
    return !this.dev && limit > 0 && css.reduce((n, h) => n + this.cssSize(h), 0) < limit;
  }

  /** En-tête Link de préchargement (Cloudflare le transforme en 103 Early Hints). */
  linkHeader(css: string[]): string | null {
    if (!css.length || this.shouldInline(css)) return null;
    return css.map((h) => `<${h}>; rel=preload; as=style`).join(", ");
  }

  render(meta: Meta, css: string[], body: string, islands: Set<string>, nonce: string): string {
    const lang = meta.lang && /^[A-Za-z-]{2,20}$/.test(meta.lang) ? meta.lang : this.cfg.site.lang;
    const n = escapeAttr(nonce);
    return (
      `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width, initial-scale=1">` +
      renderHead(meta) +
      this.styles(css, n) +
      this.scripts(islands, n) +
      this.speculation(n) +
      `</head><body>${body}${this.liveReload(n)}</body></html>`
    );
  }

  private styles(css: string[], n: string): string {
    if (css.length === 0) return ""; // pas de CSS : pas de balise vide
    if (this.shouldInline(css)) {
      const text = css.map((h) => this.readCss(h)).join("").replace(/<\/style/gi, "<\\/style");
      return `<style nonce="${n}">${text}</style>`;
    }
    return css.map((href) => `<link rel="stylesheet" href="${escapeAttr(href)}">`).join("");
  }

  /** Vitesse : démarrage + îlots de la page + leurs dépendances préchargés d'un coup (pas de cascade). */
  private scripts(islands: Set<string>, n: string): string {
    const m = this.getManifest();
    if (islands.size === 0 || !m.boot) return "";
    const files = new Set<string>();
    const add = (u: string | undefined) => {
      if (!u || files.has(u)) return;
      files.add(u);
      for (const d of m.deps?.[u] ?? []) add(d);
    };
    add(m.boot);
    for (const id of islands) add(m.islands[id]);
    return (
      [...files].map((u) => `<link rel="modulepreload" href="${escapeAttr(u)}">`).join("") +
      `<script type="module" src="${escapeAttr(m.boot)}" nonce="${n}"></script>`
    );
  }

  /** Navigation instantanée : la page suivante est pré-rendue au survol d'un lien (Speculation Rules). */
  private speculation(n: string): string {
    const mode = this.cfg.performance.prefetch;
    if (mode === "off") return "";
    const rule = {
      where: { and: [{ href_matches: "/*" }, { not: { href_matches: "/api/*" } }, { not: { selector_matches: NO_PRERENDER } }] },
      eagerness: "moderate",
    };
    // Calculé une seule fois (seul le nonce change d'une page à l'autre).
    this.rulesJson ??= JSON.stringify(
      mode === "prefetch" ? { prefetch: [rule] } : { prerender: [rule], prefetch: [{ ...rule, eagerness: "conservative" }] },
    );
    return `<script type="speculationrules" nonce="${n}">${this.rulesJson}</script>`;
  }

  /** Développement : la page se recharge toute seule après chaque recompilation. */
  private liveReload(n: string): string {
    // Dev : rechargement automatique ; une modification de style seule remplace le CSS sans recharger.
    return this.dev ? `<script nonce="${n}">${DEV_RELOAD}</script>` : "";
  }
}
