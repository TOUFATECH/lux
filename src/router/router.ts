// Routage par dossiers, comme l'App Router de Next.js :
//   app/page.tsx               → /
//   app/blog/[slug]/page.tsx   → /blog/:slug
//   app/docs/[...path]/page.tsx→ /docs/* (attrape-tout)
//   app/(site)/contact/page.tsx→ /contact (les parenthèses n'apparaissent pas dans l'URL)
//   app/api/hello/route.ts     → route API (GET, POST…)
//   app/_composants/…          → dossier privé, ignoré

import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export type Segment =
  | { type: "static"; value: string }
  | { type: "dynamic"; name: string }
  | { type: "catchall"; name: string };

export interface RouteEntry {
  /** URL lisible, ex. /blog/[slug] */
  path: string;
  segments: Segment[];
  /** Nom de sortie compilé du fichier page (ex. app/blog/[slug]/page) */
  page?: string;
  /** Nom de sortie compilé du fichier route API */
  route?: string;
  /** Layouts à appliquer, de la racine vers la page */
  layouts: string[];
  /** Page d'erreur la plus proche (error.tsx), affichée si le rendu plante */
  error?: string;
  /** Nombre de layouts au-dessus de cette page d'erreur (elle s'affiche dedans) */
  errorDepth?: number;
}

export interface ScanResult {
  routes: RouteEntry[];
  notFound?: string;
  rootLayout?: string;
  /** app/middleware.ts : exécuté avant chaque page et route API */
  middleware?: string;
  /** app/error.tsx racine (erreurs hors page, ex. 404 qui plante) */
  rootError?: string;
  /** nom de sortie → chemin source absolu (pour esbuild) */
  entries: Record<string, string>;
}

const EXT = /\.(tsx|ts|jsx|js)$/;
const SPECIAL = ["page", "layout", "route", "not-found", "error", "middleware"] as const;

/** Parcourt app/ et construit la liste des routes. */
export function scanApp(appDir: string): ScanResult {
  const routes: RouteEntry[] = [];
  const entries: Record<string, string> = {};
  let notFound: string | undefined;
  let rootLayout: string | undefined;
  let middleware: string | undefined;
  let rootError: string | undefined;

  function walk(dir: string, rel: string[], urlSegs: Segment[], layouts: string[], err?: { file: string; depth: number }) {
    const names = readdirSync(dir).sort();
    const files: Partial<Record<(typeof SPECIAL)[number], string>> = {};
    for (const name of names) {
      const full = join(dir, name);
      if (statSync(full).isFile() && EXT.test(name)) {
        const base = name.replace(EXT, "") as (typeof SPECIAL)[number];
        if ((SPECIAL as readonly string[]).includes(base)) {
          const out = ["app", ...rel, base].join("/");
          files[base] = out;
          entries[out] = full;
        }
      }
    }

    const chain = files.layout ? [...layouts, files.layout] : layouts;
    // error.tsx s'affiche à l'intérieur du layout de son dossier.
    const errorHere = files.error ? { file: files.error, depth: chain.length } : err;
    if (rel.length === 0) {
      notFound = files["not-found"];
      rootLayout = files.layout;
      middleware = files.middleware;
      rootError = files.error;
    } else if (files.middleware) {
      throw new Error(`LUX : middleware.ts doit être à la racine de app/ (trouvé dans ${dir})`);
    }
    if (files.page && files.route) {
      throw new Error(`LUX : page et route dans le même dossier (${dir}). Choisis l'un ou l'autre.`);
    }
    if (files.page || files.route) {
      routes.push({
        path: "/" + urlSegs.map(segLabel).join("/"),
        segments: urlSegs,
        page: files.page,
        route: files.route,
        layouts: files.page ? chain : [],
        ...(files.page && errorHere ? { error: errorHere.file, errorDepth: errorHere.depth } : {}),
      });
    }

    for (const name of names) {
      const full = join(dir, name);
      if (!statSync(full).isDirectory() || name.startsWith("_") || name.startsWith(".")) continue;
      walk(full, [...rel, name], [...urlSegs, ...parseSegment(name)], chain, errorHere);
    }
  }

  walk(appDir, [], [], []);
  routes.sort(compareRoutes);
  return { routes, notFound, rootLayout, middleware, rootError, entries };
}

function parseSegment(name: string): Segment[] {
  if (/^\(.+\)$/.test(name)) return []; // groupe de routes
  const catchall = name.match(/^\[\.\.\.([A-Za-z_][\w]*)\]$/);
  if (catchall) return [{ type: "catchall", name: catchall[1] }];
  const dyn = name.match(/^\[([A-Za-z_][\w]*)\]$/);
  if (dyn) return [{ type: "dynamic", name: dyn[1] }];
  return [{ type: "static", value: name }];
}

function segLabel(s: Segment): string {
  return s.type === "static" ? s.value : s.type === "dynamic" ? `[${s.name}]` : `[...${s.name}]`;
}

// Priorité : segment fixe > dynamique > attrape-tout, puis le plus long d'abord.
const RANK = { static: 0, dynamic: 1, catchall: 2 };
function compareRoutes(a: RouteEntry, b: RouteEntry): number {
  const n = Math.max(a.segments.length, b.segments.length);
  for (let i = 0; i < n; i++) {
    const sa = a.segments[i];
    const sb = b.segments[i];
    if (!sa) return -1;
    if (!sb) return 1;
    const d = RANK[sa.type] - RANK[sb.type];
    if (d !== 0) return d;
  }
  return 0;
}

/** Trouve la route qui correspond à l'URL et extrait les paramètres. */
export function matchRoute(
  routes: RouteEntry[],
  pathname: string,
): { route: RouteEntry; params: Record<string, string | string[]> } | null {
  const parts = pathname.split("/").filter(Boolean);
  let decoded: string[];
  try {
    decoded = parts.map(decodeURIComponent);
  } catch {
    return null; // URL mal encodée
  }

  outer: for (const route of routes) {
    const params: Record<string, string | string[]> = {};
    const segs = route.segments;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (s.type === "catchall") {
        const rest = decoded.slice(i);
        if (rest.length === 0) continue outer;
        params[s.name] = rest;
        return { route, params };
      }
      const part = decoded[i];
      if (part === undefined) continue outer;
      if (s.type === "static" && s.value !== part) continue outer;
      if (s.type === "dynamic") params[s.name] = part;
    }
    if (decoded.length === segs.length) return { route, params };
  }
  return null;
}

/** Accélération : les routes fixes sont trouvées en accès direct (table),
 *  seules les routes dynamiques sont testées une par une. */
export function createMatcher(routes: RouteEntry[]) {
  const exact = new Map<string, RouteEntry>();
  const dynamic: RouteEntry[] = [];
  for (const r of routes) {
    if (r.segments.every((s) => s.type === "static")) exact.set(r.path, r);
    else dynamic.push(r);
  }
  return (pathname: string) => {
    const clean = "/" + pathname.split("/").filter(Boolean).join("/");
    const hit = exact.get(clean);
    if (hit) return { route: hit, params: {} as Record<string, string | string[]> };
    return matchRoute(dynamic, pathname);
  };
}
