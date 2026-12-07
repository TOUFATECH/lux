// LUX Check : contrôle de sécurité du code de l'appli, lancé à chaque build
// et à la demande avec « lux check ». Il protège le développeur de ses propres erreurs.
//
//  ERREUR (le build s'arrête) :
//   - clé secrète écrite en dur dans un composant "use client" (elle serait publique)
//   - fichier .env ou clé privée dans public/
//  AVERTISSEMENT (le build continue) :
//   - clé secrète écrite en dur côté serveur (à mettre dans une variable d'environnement)
//   - requête SQL construite avec ${…} (injection SQL)
//   - commande système construite avec ${…} (injection de commande)
//   - eval() / new Function() (exécution de code arbitraire)
//   - dangerouslySetInnerHTML avec une valeur non fixe (XSS)
//   - export const cors = true (API ouverte à tous les sites)
//   - lien http:// non sécurisé
//   - .env absent du .gitignore

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export interface Finding {
  level: "erreur" | "alerte";
  file: string;
  line: number;
  message: string;
}

/** Clés secrètes reconnues (format officiel de chaque service). */
export const SECRET_PATTERNS: { name: string; re: RegExp }[] = [
  { name: "clé secrète Stripe", re: /\b(sk|rk)_(live|test)_[0-9a-zA-Z]{16,}/ },
  { name: "clé AWS", re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: "clé privée", re: /-----BEGIN ([A-Z]+ )?PRIVATE KEY-----/ },
  { name: "jeton GitHub", re: /\b(ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{36}\b|\bgithub_pat_[0-9A-Za-z_]{50,}/ },
  { name: "clé OpenAI", re: /\bsk-(proj-)?[A-Za-z0-9_-]{32,}/ },
  { name: "clé Anthropic", re: /\bsk-ant-[A-Za-z0-9_-]{32,}/ },
  { name: "jeton Slack", re: /\bxox[abprs]-[0-9A-Za-z-]{10,}/ },
  { name: "clé SendGrid", re: /\bSG\.[0-9A-Za-z_-]{22}\.[0-9A-Za-z_-]{43}\b/ },
  { name: "jeton Vercel", re: /\bvercel_[0-9A-Za-z]{24,}/i },
];

/** Cherche les secrets dans un texte. Détecte aussi les JWT Supabase « service_role ». */
export function findSecrets(text: string): { name: string; index: number }[] {
  const found: { name: string; index: number }[] = [];
  for (const { name, re } of SECRET_PATTERNS) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    for (const m of text.matchAll(g)) found.push({ name, index: m.index ?? 0 });
  }
  // JWT : on décode la charge utile pour repérer les clés d'administration.
  for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    try {
      const payload = JSON.parse(Buffer.from(m[1], "base64url").toString("utf8"));
      if (payload.role === "service_role") found.push({ name: "clé Supabase service_role (accès total à la base)", index: m.index ?? 0 });
    } catch {
      /* pas un JWT valide */
    }
  }
  return found;
}

const RULES: { re: RegExp; message: string }[] = [
  { re: /`\s*(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER)\b[^`]*\$\{/i, message: "Requête SQL construite avec ${…} : risque d'injection SQL. Utilise des paramètres ($1, ?) ou ton ORM." },
  { re: /\b(exec|execSync|spawn|spawnSync)\s*\(\s*`[^`]*\$\{/, message: "Commande système construite avec ${…} : risque d'injection de commande. Utilise execFile avec un tableau d'arguments." },
  { re: /\beval\s*\(|\bnew\s+Function\s*\(/, message: "eval() / new Function() : exécute du code arbitraire (et bloqué par la CSP côté navigateur)." },
  { re: /dangerouslySetInnerHTML\s*=\s*\{\s*\{\s*__html\s*:\s*(?!["'`][^${}]*["'`]\s*\})/, message: "dangerouslySetInnerHTML avec une valeur variable : risque XSS. Nettoie le HTML (ex. DOMPurify) ou utilise du JSX." },
  { re: /export\s+const\s+cors\s*=\s*true/, message: "cors = true : cette API accepte les écritures venant de n'importe quel site. Vérifie que c'est voulu." },
  { re: /["'`]http:\/\/(?!localhost|127\.0\.0\.1|\[::1\]|www\.w3\.org|www\.sitemaps\.org)/, message: "Lien http:// non sécurisé : préfère https://." },
  { re: /\.innerHTML\s*=/, message: "Affectation innerHTML : risque XSS. Utilise du JSX ou textContent." },
];

const SOURCE = /\.(tsx|ts|jsx|js|mjs|cjs)$/;
const USE_CLIENT = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["']use client["']/;
const SKIP = new Set(["node_modules", ".lux", ".lux-next", ".lux-old", ".lux-cache", ".git", "dist"]);

const lineOf = (text: string, index: number) => text.slice(0, index).split("\n").length;

/** Analyse tout le projet et renvoie la liste des problèmes trouvés. */
export function checkProject(root: string): Finding[] {
  const findings: Finding[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (SKIP.has(name)) continue;
      const full = join(dir, name);
      const rel = relative(root, full);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
        continue;
      }
      // Fichiers sensibles dans public/ : ils seraient téléchargeables par tous.
      if (rel.split(/[\\/]/)[0] === "public" && /(^\.env|\.pem$|\.key$|id_rsa|\.sqlite$|\.db$)/i.test(name)) {
        findings.push({ level: "erreur", file: rel, line: 1, message: "Fichier sensible dans public/ : il serait téléchargeable par n'importe qui." });
        continue;
      }
      if (!SOURCE.test(name) || name.endsWith(".d.ts") || st.size > 2_000_000) continue;
      const text = readFileSync(full, "utf8");
      const isClient = USE_CLIENT.test(text);
      for (const s of findSecrets(text)) {
        findings.push({
          level: isClient ? "erreur" : "alerte",
          file: rel,
          line: lineOf(text, s.index),
          message: isClient
            ? `${s.name} dans un composant "use client" : elle serait PUBLIQUE. Garde-la côté serveur dans une variable d'environnement.`
            : `${s.name} écrite en dur : mets-la dans une variable d'environnement (.env) et ne la versionne pas.`,
        });
      }
      for (const rule of RULES) {
        const g = new RegExp(rule.re.source, rule.re.flags + "g");
        for (const m of text.matchAll(g)) {
          findings.push({ level: "alerte", file: rel, line: lineOf(text, m.index ?? 0), message: rule.message });
        }
      }
    }
  };
  walk(root);
  findings.push(...checkCachedPages(root));

  // .env versionné par erreur ?
  if (existsSync(join(root, ".env"))) {
    const gi = existsSync(join(root, ".gitignore")) ? readFileSync(join(root, ".gitignore"), "utf8") : "";
    if (!/^\.env/m.test(gi)) findings.push({ level: "alerte", file: ".gitignore", line: 1, message: "Ajoute .env au .gitignore : tes secrets partiraient sur GitHub." });
  }
  return findings;
}

/** Affiche le rapport. Renvoie le nombre d'erreurs bloquantes. */
export function printFindings(findings: Finding[]): number {
  if (findings.length === 0) {
    console.log("  🔒 LUX Check : aucun problème de sécurité détecté");
    return 0;
  }
  const errors = findings.filter((f) => f.level === "erreur");
  for (const f of findings) {
    console.log(`  ${f.level === "erreur" ? "✗ ERREUR" : "⚠ alerte"}  ${f.file}:${f.line}  ${f.message}`);
  }
  console.log(`  🔒 LUX Check : ${errors.length} erreur(s), ${findings.length - errors.length} alerte(s)`);
  return errors.length;
}

// Page en cache qui lit la requête (cookies, en-têtes), elle ou un de ses layouts :
// le premier visiteur fixe la page pour tous les autres (fuite de données entre clients).
const READS_REQUEST = /\brequest\b/;
const CACHED = /export\s+const\s+cache\s*=/;

/** Retire les commentaires et la fonction `action` (jamais mise en cache) avant d'analyser. */
function renderCode(text: string): string {
  let code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
  const start = code.search(/export\s+(async\s+)?function\s+action\s*\(/);
  if (start >= 0) {
    // Fin de la fonction : accolade fermante correspondante.
    let i = code.indexOf("{", code.indexOf(")", start));
    let depth = 0;
    for (; i < code.length; i++) {
      if (code[i] === "{") depth++;
      else if (code[i] === "}" && --depth === 0) break;
    }
    code = code.slice(0, start) + code.slice(i + 1);
  }
  return code;
}

function checkCachedPages(root: string): Finding[] {
  const app = join(root, "app");
  if (!existsSync(app)) return [];
  const out: Finding[] = [];
  const layoutReads = new Map<string, string>(); // dossier → fichier layout qui lit la requête
  const pages: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/^layout\.(tsx|ts|jsx|js)$/.test(name) && READS_REQUEST.test(renderCode(readFileSync(full, "utf8")))) layoutReads.set(dir, full);
      else if (/^page\.(tsx|ts|jsx|js)$/.test(name)) pages.push(full);
    }
  };
  walk(app);
  for (const page of pages) {
    const text = readFileSync(page, "utf8");
    if (!CACHED.test(text)) continue;
    const line = lineOf(text, text.search(CACHED));
    if (READS_REQUEST.test(renderCode(text))) {
      out.push({ level: "alerte", file: relative(root, page), line, message: "Page en cache qui lit la requête (cookies, en-têtes) : un visiteur pourrait voir la page d'un autre. Retire `cache` ou ne lis pas `request`." });
      continue;
    }
    // Un layout parent qui lit la requête contamine aussi la page en cache.
    for (let dir = join(page, ".."); dir.startsWith(app); dir = join(dir, "..")) {
      const layout = layoutReads.get(dir);
      if (layout) {
        out.push({ level: "alerte", file: relative(root, page), line, message: `Page en cache sous un layout qui lit la requête (${relative(root, layout)}) : le contenu du layout (panier, compte…) serait le même pour tous. Retire \`cache\` ou lis ces données dans un îlot.` });
        break;
      }
      if (dir === app) break;
    }
  }
  return out;
}
