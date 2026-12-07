// Paiement Stripe Checkout (sans SDK : simple fetch).
// Le client paie sur la page sécurisée de Stripe : aucune carte ne passe par ton serveur.
//
// Sans STRIPE_SECRET_KEY (.env), la boutique passe en « mode démo » : le paiement
// est simulé, pour pouvoir tout tester sans compte Stripe.

import { createHmac, timingSafeEqual } from "node:crypto";
import type { Commande } from "./commandes.server";

export const modeDemo = () => !process.env.STRIPE_SECRET_KEY;

/** Crée une session de paiement Stripe et renvoie l'adresse de la page de paiement. */
export async function creerPaiement(cmd: Commande, site: string): Promise<string> {
  const key = process.env.STRIPE_SECRET_KEY!;
  if (key.startsWith("sk_live_") && process.env.NODE_ENV !== "production") {
    throw new Error("Clé Stripe LIVE utilisée hors production : utilise une clé sk_test_ en développement.");
  }
  const body = new URLSearchParams({
    mode: "payment",
    success_url: `${site}/commande/confirmation?id=${cmd.id}`,
    cancel_url: `${site}/commande/paiement`,
    client_reference_id: cmd.id,
    customer_email: cmd.adresse!.email,
    "metadata[commande]": cmd.id,
  });
  cmd.panier.lignes.forEach((l, i) => {
    body.set(`line_items[${i}][quantity]`, String(l.quantite));
    body.set(`line_items[${i}][price_data][currency]`, "eur");
    body.set(`line_items[${i}][price_data][unit_amount]`, String(l.produit.prix)); // prix du catalogue
    body.set(`line_items[${i}][price_data][product_data][name]`, l.produit.nom);
  });
  if (cmd.panier.livraison > 0) {
    const i = cmd.panier.lignes.length;
    body.set(`line_items[${i}][quantity]`, "1");
    body.set(`line_items[${i}][price_data][currency]`, "eur");
    body.set(`line_items[${i}][price_data][unit_amount]`, String(cmd.panier.livraison));
    body.set(`line_items[${i}][price_data][product_data][name]`, "Livraison");
  }
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": cmd.id },
    body,
  });
  const data = await r.json();
  if (!r.ok) throw new Error(`Stripe : ${data?.error?.message ?? r.status}`);
  return data.url;
}

/** Vérifie la signature d'un webhook Stripe (en-tête Stripe-Signature : t=…,v1=…).
 *  Sans cette vérification, n'importe qui pourrait marquer une commande comme payée. */
export function verifierWebhook(payload: string, entete: string | null, secret: string, toleranceSec = 300): boolean {
  if (!entete || !secret) return false;
  const parts = Object.fromEntries(entete.split(",").map((p) => p.split("=", 2) as [string, string]));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false; // anti-rejeu
  const attendu = Buffer.from(createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex"));
  return entete
    .split(",")
    .filter((p) => p.startsWith("v1="))
    .some((p) => {
      const recu = Buffer.from(p.slice(3));
      return recu.length === attendu.length && timingSafeEqual(recu, attendu);
    });
}
