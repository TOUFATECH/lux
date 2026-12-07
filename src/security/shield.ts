// LUX Shield : protection anti-bot activée automatiquement, sans rien écrire.
//
//  1. Scanners connus (sqlmap, nikto, wpscan…) → refusés.
//  2. Sondes de failles (/wp-admin, /.env, *.php…) → 404 ; l'IP est bannie
//     après plusieurs tentatives (réglages security.banAfter / banDuration).
//  3. Limite globale par IP, et plus stricte pour les envois (POST, PUT…).
//  4. Formulaires : champ piège invisible (honeypot) + jeton signé avec l'heure
//     d'affichage, injectés tout seuls dans chaque <form method="post">.

import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { ResolvedConfig } from "../config/config.js";
import { clientIp } from "./origin.js";
import { RateLimiter } from "./rate-limit.js";

// Outils d'attaque automatiques identifiés par leur User-Agent.
const BAD_AGENTS = /sqlmap|nikto|nmap|masscan|zgrab|nuclei|wpscan|acunetix|netsparker|dirbuster|gobuster|ffuf|feroxbuster|hydra|havij|openvas|w3af|whatweb|jorgee|zmeu/i;

// Chemins sondés par les robots à la recherche de failles (un site LUX n'en a aucun).
const PROBES = /\.(php\d?|aspx?|jsp|cgi|env|ini|bak|sql|old|swp)$|\/(wp-admin|wp-login|wp-content|wp-includes|xmlrpc|phpmyadmin|pma|cgi-bin|\.git|\.svn|\.env|\.aws|\.ssh|vendor\/phpunit|actuator|boaform|HNAP1)(\/|$)/i;

/** Noms des champs cachés des formulaires. */
export const HONEYPOT = "lux_website"; // nom attirant pour les robots qui remplissent tout
export const TOKEN = "lux_t";

const STRIKE_WINDOW = 10 * 60_000; // les comportements suspects comptent sur 10 minutes

export type ShieldVerdict = { ok: true } | { ok: false; status: number; message: string; retryAfter?: number };
export type FormVerdict = "ok" | "bot" | "expired";

export class Shield {
  private strikes = new Map<string, { count: number; reset: number }>();
  private banned = new Map<string, number>(); // IP → fin du bannissement
  private limiter = new RateLimiter();

  constructor(
    private cfg: ResolvedConfig,
    private dev: boolean,
  ) {}

  private get on() {
    return this.cfg.security.shield;
  }

  /** Contrôle exécuté sur chaque requête, avant tout le reste. */
  inspect(req: IncomingMessage, pathname: string): ShieldVerdict {
    if (!this.on) return { ok: true };
    const ip = clientIp(req, this.cfg.server.trustProxy);
    const now = Date.now();
    const method = (req.method ?? "GET").toUpperCase();
    const ua = req.headers["user-agent"] ?? "";

    const banEnd = this.banned.get(ip);
    if (banEnd && banEnd > now) return { ok: false, status: 403, message: "Accès refusé." };
    if (banEnd) this.banned.delete(ip);

    if (BAD_AGENTS.test(ua)) {
      this.strike(ip, now);
      return { ok: false, status: 403, message: "Accès refusé." };
    }
    if (PROBES.test(pathname)) {
      this.strike(ip, now);
      return { ok: false, status: 404, message: "Introuvable" };
    }
    const writing = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
    if (writing && !ua) return { ok: false, status: 403, message: "Accès refusé." };

    // Limites de débit : seulement en production.
    if (!this.dev) {
      const all = this.limiter.hit(`all|${ip}`, this.cfg.security.rateLimit);
      if (all.retryAfter !== null) return { ok: false, status: 429, message: "Trop de requêtes.", retryAfter: all.retryAfter };
      if (writing) {
        const w = this.limiter.hit(`write|${ip}`, this.cfg.security.writeRateLimit);
        if (w.retryAfter !== null) return { ok: false, status: 429, message: "Trop d'envois.", retryAfter: w.retryAfter };
      }
    }
    return { ok: true };
  }

  /** Signale un robot repéré par un formulaire (honeypot, envoi trop rapide). */
  reportBot(req: IncomingMessage) {
    if (this.on) this.strike(clientIp(req, this.cfg.server.trustProxy), Date.now());
  }

  // Trop de comportements suspects → IP bannie (pas en dev).
  private strike(ip: string, now: number) {
    if (this.dev) return;
    let s = this.strikes.get(ip);
    if (!s || s.reset < now) s = { count: 0, reset: now + STRIKE_WINDOW };
    s.count++;
    this.strikes.set(ip, s);
    if (s.count >= this.cfg.security.banAfter) {
      this.banned.set(ip, now + this.cfg.security.banDuration * 1000);
      this.strikes.delete(ip);
      console.warn(`[LUX Shield] IP bannie ${this.cfg.security.banDuration} s : ${ip}`);
    }
    // Mémoire bornée même face à une attaque distribuée.
    if (this.strikes.size > 10_000) for (const [k, v] of this.strikes) if (v.reset < now) this.strikes.delete(k);
    if (this.strikes.size > 50_000) this.strikes.clear();
    if (this.banned.size > 10_000) for (const [k, end] of this.banned) if (end < now) this.banned.delete(k);
    if (this.banned.size > 50_000) this.banned.delete(this.banned.keys().next().value!);
  }

  // ---------- Formulaires : honeypot + jeton temporel signé ----------

  private sign(data: string) {
    return createHmac("sha256", this.cfg.security.secret).update(data).digest("base64url");
  }

  /** Champs cachés injectés dans chaque <form method="post"> rendu par le serveur.
   *  Le délai minimal est signé dans le jeton : un robot ne peut pas le modifier. */
  formFields(pathname: string, minDelay?: number, since?: string): string {
    if (!this.on) return "";
    // since : heure d'origine d'un formulaire déjà envoyé par un humain (réaffichage après
    // une erreur) → pas de nouveau délai à attendre pour le corriger.
    const ts = since && /^[a-z0-9]{1,12}$/.test(since) ? since : Date.now().toString(36);
    const d = Number.isInteger(minDelay) && minDelay! >= 0 && minDelay! <= 60_000 ? minDelay! : this.cfg.security.formMinDelay;
    const token = `${ts}.${d}.${this.sign(`${ts}|${d}|${pathname}`)}`;
    return (
      `<div aria-hidden="true" style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden">` +
      `<label>Ne pas remplir<input type="text" name="${HONEYPOT}" tabindex="-1" autocomplete="off"></label></div>` +
      `<input type="hidden" name="${TOKEN}" value="${token}">`
    );
  }

  /** Vérifie un formulaire reçu. "bot" = piège déclenché ; "expired" = jeton absent, faux ou trop vieux. */
  checkForm(form: FormData, pathname: string): FormVerdict {
    if (!this.on) return "ok";
    if (String(form.get(HONEYPOT) ?? "") !== "") return "bot";
    const [ts, d, sig] = String(form.get(TOKEN) ?? "").split(".");
    if (!ts || !d || !sig || !/^\d+$/.test(d)) return "expired";
    const expected = Buffer.from(this.sign(`${ts}|${d}|${pathname}`));
    const given = Buffer.from(sig);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return "expired";
    const age = Date.now() - parseInt(ts, 36);
    if (!(age >= 0) || age > this.cfg.security.formMaxAge) return "expired";
    if (age < Number(d)) return "bot"; // envoyé plus vite qu'un humain ne le peut
    return "ok";
  }
}

/** Heure d'origine (signée) d'un formulaire validé, pour la conserver au réaffichage. */
export const tokenTime = (form: FormData): string => String(form.get(TOKEN) ?? "").split(".")[0];

/** Retire les champs techniques avant de passer le formulaire à l'action. */
export function cleanForm(form: FormData): FormData {
  const out = new FormData();
  for (const [k, v] of form) if (k !== HONEYPOT && k !== TOKEN) out.append(k, v);
  return out;
}
