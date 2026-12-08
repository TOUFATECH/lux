// Panier : géré par le code de la boutique (LUX ne gère aucun cookie).
//
// Le cookie « panier » ne contient qu'un identifiant aléatoire de 128 bits,
// impossible à deviner. Le contenu (produits, quantités) reste sur le serveur,
// et les prix sont TOUJOURS relus dans le catalogue : jamais ceux du navigateur.

import { randomBytes } from "node:crypto";
import { trouverProduit, type Produit } from "./produits.server";
import { fraisLivraison } from "./prix";

const COOKIE = "panier";
const DUREE = 30 * 24 * 3600; // 30 jours
const QTE_MAX = 10;

// En mémoire pour la démo ; en production : base de données ou Redis.
const paniers = new Map<string, Map<string, number>>();

// ---------- Cookie (code du développeur) ----------

/** Lit l'identifiant de panier dans le cookie de la requête. */
export function idPanier(request: Request): string | null {
  const cookie = request.headers.get("cookie") ?? "";
  const m = /(?:^|;\s*)panier=([a-f0-9]{32})(?:;|$)/.exec(cookie);
  return m ? m[1] : null;
}

/** En-tête Set-Cookie sécurisé : HttpOnly (illisible en JS), SameSite=Lax (anti-CSRF),
 *  Secure dès que le site est en HTTPS (Safari refuse les cookies Secure en HTTP, même en local). */
export function cookiePanier(id: string, request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${id}; Path=/; Max-Age=${DUREE}; HttpOnly; SameSite=Lax${secure}`;
}

export const nouvelId = () => randomBytes(16).toString("hex");

// ---------- Contenu ----------

export interface Ligne {
  produit: Produit;
  quantite: number;
  total: number;
}

export interface Panier {
  lignes: Ligne[];
  nombre: number;
  sousTotal: number;
  livraison: number;
  total: number;
}

/** Ajoute un produit (quantité limitée au stock et à QTE_MAX). Renvoie false si impossible. */
export async function ajouter(id: string, slug: string, quantite = 1): Promise<boolean> {
  const p = await trouverProduit(slug);
  if (!p || p.stock <= 0 || !Number.isInteger(quantite) || quantite < 1) return false;
  const lignes = paniers.get(id) ?? new Map<string, number>();
  lignes.set(slug, Math.min((lignes.get(slug) ?? 0) + quantite, p.stock, QTE_MAX));
  paniers.set(id, lignes);
  return true;
}

/** Change une quantité (0 = retirer). */
export async function modifier(id: string, slug: string, quantite: number): Promise<void> {
  const lignes = paniers.get(id);
  if (!lignes || !lignes.has(slug)) return;
  const p = await trouverProduit(slug);
  if (!p || !Number.isInteger(quantite) || quantite <= 0) lignes.delete(slug);
  else lignes.set(slug, Math.min(quantite, p.stock, QTE_MAX));
}

export function vider(id: string) {
  paniers.delete(id);
}

/** Panier calculé côté serveur avec les prix du catalogue. */
export async function lirePanier(id: string | null): Promise<Panier> {
  const lignes: Ligne[] = [];
  for (const [slug, quantite] of id ? (paniers.get(id) ?? []) : []) {
    const produit = await trouverProduit(slug);
    if (produit) lignes.push({ produit, quantite, total: produit.prix * quantite });
  }
  const sousTotal = lignes.reduce((n, l) => n + l.total, 0);
  const livraison = fraisLivraison(sousTotal);
  return { lignes, nombre: lignes.reduce((n, l) => n + l.quantite, 0), sousTotal, livraison, total: sousTotal + livraison };
}
