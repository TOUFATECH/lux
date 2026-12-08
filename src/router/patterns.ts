// Motifs d'adresse des réglages (redirections, en-têtes, middleware) :
//   "/blog/:slug"  → un morceau (sans /)
//   "/docs/*"      → tout le reste (y compris vide)
// Comparés à l'adresse NORMALISÉE (décodée, sans // ni ./..), la même que le routeur :
// impossible de contourner une règle avec /Admin, //admin ou /%61dmin.

export interface Pattern {
  test(pathname: string): Record<string, string> | null;
}

const cache = new Map<string, Pattern>();

export function compilePattern(pattern: string): Pattern {
  let p = cache.get(pattern);
  if (p) return p;
  const names: string[] = [];
  const re = new RegExp(
    "^" +
      pattern
        .replace(/\/+$/, "")
        .split("/")
        .map((part) => {
          if (part === "*") return (names.push("*"), "(?:/(.*))?");
          if (part.startsWith(":")) return (names.push(part.slice(1)), "/([^/]+)");
          return part === "" ? "" : "/" + part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        })
        .join("") +
      "/?$",
    "i",
  );
  p = {
    test(pathname) {
      const m = re.exec(pathname);
      if (!m) return null;
      const out: Record<string, string> = {};
      names.forEach((n, i) => (out[n] = m[i + 1] ?? ""));
      return out;
    },
  };
  cache.set(pattern, p);
  return p;
}

/** Remplace :nom et * dans une adresse de destination. */
export function fillPattern(target: string, params: Record<string, string>): string {
  return target.replace(/:([A-Za-z_]\w*)|\*/g, (m, name) => {
    const v = name ? params[name] : params["*"];
    return v === undefined ? m : v.split("/").map(encodeURIComponent).join("/");
  });
}

/** Adresse normalisée : décodée, segments vides, « . » et « .. » retirés. null si mal encodée. */
export function normalizePath(pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const out: string[] = [];
  for (const seg of decoded.split(/[\\/]+/)) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return "/" + out.join("/");
}
