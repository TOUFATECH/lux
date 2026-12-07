// LUX Shield : protection anti-bot activée automatiquement, sans rien écrire.
//
//  1. Scanners connus (sqlmap, nikto, wpscan…) → refusés.
//  2. Sondes de failles (/wp-admin, /.env, *.php…) → 404, et l'IP est bannie
//     1 heure après 5 tentatives en 10 minutes.
//  3. Limite globale par IP (600 requêtes/min) et plus stricte pour les envois
//     (60 POST/PUT/PATCH/DELETE par minute).
//  4. Formulaires : champ piège invisible (honeypot) + jeton signé avec l'heure
//     d'affichage, injectés tout seuls dans chaque <form method="post">.
//
// Réglages par variables d'environnement :
//   LUX_SHIELD=off          désactive tout (déconseillé)
//   LUX_SECRET=…            clé de signature des formulaires (sinon clé aléatoire au démarrage)
//   LUX_RATE_LIMIT=600      requêtes par minute et par IP
//   LUX_TRUST_PROXY=1       derrière Cloudflare/Nginx, pour lire la vraie IP

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { checkRateLimit, clientIp } from "./guard.js";

const enabled = () => process.env.LUX_SHIELD !== "off";
const SECRET = process.env.LUX_SECRET || randomBytes(32).toString("hex");

// Outils d'attaque automatiques identifiés par leur User-Agent.
const BAD_AGENTS = /sqlmap|nikto|nmap|masscan|zgrab|nuclei|wpscan|acunetix|netsparker|dirbuster|gobuster|ffuf|feroxbuster|hydra|havij|openvas|w3af|whatweb|jorgee|zmeu/i;

// Chemins sondés par les robots à la recherche de failles (le site LUX n'en a aucun).
const PROBES = /\.(php\d?|aspx?|jsp|cgi|env|ini|bak|sql|old|swp)$|\/(wp-admin|wp-login|wp-content|wp-includes|xmlrpc|phpmyadmin|pma|cgi-bin|\.git|\.svn|\.env|\.aws|\.ssh|vendor\/phpunit|actuator|boaform|HNAP1)(\/|$)/i;

const strikes = new Map<string, { count: number; reset: number }>();
const banned = new Map<string, number>(); // IP → fin du bannissement

export type ShieldVerdict = { ok: true } | { ok: false; status: number; message: string; retryAfter?: number };

/** Contrôle exécuté sur chaque requête, avant tout le reste. */
export function inspect(req: IncomingMessage, pathname: string, dev: boolean): ShieldVerdict {
  if (!enabled()) return { ok: true };
  const ip = clientIp(req);
  const now = Date.now();
  const method = (req.method ?? "GET").toUpperCase();
  const ua = req.headers["user-agent"] ?? "";

  const banEnd = banned.get(ip);
  if (banEnd && banEnd > now) return { ok: false, status: 403, message: "Accès refusé." };
  if (banEnd) banned.delete(ip);

  if (BAD_AGENTS.test(ua)) {
    strike(ip, now, dev);
    return { ok: false, status: 403, message: "Accès refusé." };
  }
  if (PROBES.test(pathname)) {
    strike(ip, now, dev);
    return { ok: false, status: 404, message: "Introuvable" };
  }
  const writing = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  if (writing && !ua) return { ok: false, status: 403, message: "Accès refusé." };

  if (!dev) {
    const max = Number(process.env.LUX_RATE_LIMIT) || 600;
    const all = checkRateLimit(`shield|${ip}`, { max, window: 60 });
    if (all.retryAfter !== null) return { ok: false, status: 429, message: "Trop de requêtes.", retryAfter: all.retryAfter };
    if (writing) {
      const w = checkRateLimit(`shield-write|${ip}`, { max: 60, window: 60 });
      if (w.retryAfter !== null) return { ok: false, status: 429, message: "Trop d'envois.", retryAfter: w.retryAfter };
    }
  }
  return { ok: true };
}

/** Signale un robot repéré par un formulaire (honeypot, envoi trop rapide). */
export function reportBot(req: IncomingMessage, dev: boolean) {
  if (enabled()) strike(clientIp(req), Date.now(), dev);
}

// 5 comportements suspects en 10 minutes → IP bannie 1 heure (pas en dev).
function strike(ip: string, now: number, dev: boolean) {
  if (dev) return;
  let s = strikes.get(ip);
  if (!s || s.reset < now) s = { count: 0, reset: now + 10 * 60_000 };
  s.count++;
  strikes.set(ip, s);
  if (s.count >= 5) {
    banned.set(ip, now + 60 * 60_000);
    strikes.delete(ip);
    console.warn(`[LUX Shield] IP bannie 1 h : ${ip}`);
  }
  // Mémoire bornée même face à des milliers d'IP (attaque distribuée).
  if (strikes.size > 10_000) for (const [k, v] of strikes) if (v.reset < now) strikes.delete(k);
  if (strikes.size > 50_000) strikes.clear();
  if (banned.size > 10_000) for (const [k, end] of banned) if (end < now) banned.delete(k);
  if (banned.size > 50_000) banned.delete(banned.keys().next().value!);
}

// ---------- Formulaires : honeypot + jeton temporel signé ----------

export const HONEYPOT = "lux_website"; // nom attirant pour les robots qui remplissent tout
export const TOKEN = "lux_t";
const MIN_DELAY = 1500; // un humain met plus d'1,5 s à remplir un formulaire
const MAX_AGE = 2 * 60 * 60_000; // jeton valable 2 heures

const sign = (data: string) => createHmac("sha256", SECRET).update(data).digest("base64url");

/** Champs cachés injectés dans chaque <form method="post"> rendu par le serveur. */
export function formFields(pathname: string): string {
  if (!enabled()) return "";
  const ts = Date.now().toString(36);
  const token = `${ts}.${sign(ts + "|" + pathname)}`;
  return (
    `<div aria-hidden="true" style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden">` +
    `<label>Ne pas remplir<input type="text" name="${HONEYPOT}" tabindex="-1" autocomplete="off"></label></div>` +
    `<input type="hidden" name="${TOKEN}" value="${token}">`
  );
}

export type FormVerdict = "ok" | "bot" | "expired";

/** Vérifie un formulaire reçu. "bot" = piège déclenché ; "expired" = jeton absent, faux ou trop vieux. */
export function checkForm(form: FormData, pathname: string): FormVerdict {
  if (!enabled()) return "ok";
  if (String(form.get(HONEYPOT) ?? "") !== "") return "bot";
  const token = String(form.get(TOKEN) ?? "");
  const [ts, sig] = token.split(".");
  if (!ts || !sig) return "expired";
  const expected = Buffer.from(sign(ts + "|" + pathname));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return "expired";
  const age = Date.now() - parseInt(ts, 36);
  if (!(age >= 0) || age > MAX_AGE) return "expired";
  if (age < MIN_DELAY) return "bot";
  return "ok";
}

/** Retire les champs techniques avant de passer le formulaire à l'action. */
export function cleanForm(form: FormData): FormData {
  const out = new FormData();
  for (const [k, v] of form) if (k !== HONEYPOT && k !== TOKEN) out.append(k, v);
  return out;
}
