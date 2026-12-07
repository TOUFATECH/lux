// Cookies sécurisés par défaut, pour les routes API et les actions.
//   const c = getCookies(request);            → { session: "…" }
//   headers.append("Set-Cookie", setCookie("session", id, { maxAge: 3600 }));
// Par défaut : HttpOnly (illisible par le JavaScript → protégé du vol par XSS),
// Secure (HTTPS seulement), SameSite=Lax (protège du CSRF), Path=/.

export interface CookieOptions {
  maxAge?: number; // secondes
  expires?: Date;
  path?: string;
  domain?: string;
  httpOnly?: boolean; // défaut : true
  secure?: boolean; // défaut : true
  sameSite?: "Lax" | "Strict" | "None"; // défaut : "Lax"
}

// Caractères autorisés (RFC 6265) : empêche l'injection d'en-têtes (\r\n, ;…).
const NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

export function setCookie(name: string, value: string, opts: CookieOptions = {}): string {
  if (!NAME.test(name)) throw new Error(`LUX : nom de cookie invalide « ${name} »`);
  const sameSite = opts.sameSite ?? "Lax";
  const secure = opts.secure ?? true;
  if (sameSite === "None" && !secure) throw new Error("LUX : SameSite=None exige Secure.");
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path ?? "/"}`];
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(opts.maxAge)}`);
  if (opts.expires) parts.push(`Expires=${opts.expires.toUTCString()}`);
  if (opts.domain) {
    if (!/^[A-Za-z0-9.-]+$/.test(opts.domain)) throw new Error("LUX : domaine de cookie invalide");
    parts.push(`Domain=${opts.domain}`);
  }
  if (opts.httpOnly ?? true) parts.push("HttpOnly");
  if (secure) parts.push("Secure");
  parts.push(`SameSite=${sameSite}`);
  return parts.join("; ");
}

/** Supprime un cookie. */
export function deleteCookie(name: string, opts: Pick<CookieOptions, "path" | "domain"> = {}): string {
  return setCookie(name, "", { ...opts, maxAge: 0 });
}

/** Lit les cookies d'une requête. */
export function getCookies(request: Request): Record<string, string> {
  const out: Record<string, string> = Object.create(null); // pas de pollution de prototype
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    if (!NAME.test(k)) continue;
    try {
      out[k] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[k] = part.slice(i + 1).trim();
    }
  }
  return out;
}
