// Commandes (en mémoire pour la démo ; en production : base de données).
// Une commande n'est « payée » que lorsque Stripe le confirme (webhook),
// jamais parce que le client arrive sur la page de confirmation.

import { randomBytes } from "node:crypto";
import type { Panier } from "./panier.server";

export interface Adresse {
  nom: string;
  email: string;
  telephone: string;
  adresse: string;
  commune: string;
}

export interface Commande {
  id: string;
  panierId: string;
  panier: Panier; // figé au moment de la commande
  adresse?: Adresse;
  statut: "en_attente" | "payee" | "annulee";
  creeLe: Date;
}

const commandes = new Map<string, Commande>();

/** Communes de Mayotte livrées. */
export const COMMUNES = [
  "Acoua", "Bandraboua", "Bandrélé", "Bouéni", "Chiconi", "Chirongui", "Dembeni", "Dzaoudzi",
  "Kani-Kéli", "Koungou", "Mamoudzou", "Mtsamboro", "M'Tsangamouji", "Ouangani", "Pamandzi", "Sada", "Tsingoni",
];

export function creerOuMettreAJour(panierId: string, panier: Panier, adresse: Adresse): Commande {
  const existante = [...commandes.values()].find((c) => c.panierId === panierId && c.statut === "en_attente");
  const cmd: Commande = existante ?? { id: "CMD-" + randomBytes(5).toString("hex").toUpperCase(), panierId, panier, statut: "en_attente", creeLe: new Date() };
  cmd.panier = panier;
  cmd.adresse = adresse;
  commandes.set(cmd.id, cmd);
  return cmd;
}

export const commandeEnCours = (panierId: string) =>
  [...commandes.values()].find((c) => c.panierId === panierId && c.statut === "en_attente");

export const trouverCommande = (id: string) => commandes.get(id);

export function marquerPayee(id: string): Commande | undefined {
  const c = commandes.get(id);
  if (c && c.statut === "en_attente") c.statut = "payee";
  return c;
}

/** Valide les champs de livraison. Renvoie un message d'erreur ou null. */
export function validerAdresse(a: Adresse): string | null {
  if (a.nom.length < 2 || a.nom.length > 80) return "Indique ton nom.";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email) || a.email.length > 120) return "Adresse e-mail invalide.";
  if (!/^(\+262|0)[\s.]?[1-9]([\s.]?\d{2}){4}$/.test(a.telephone)) return "Numéro de téléphone invalide (ex.\u00a00639\u00a012\u00a034\u00a056).";
  if (a.adresse.length < 5 || a.adresse.length > 200) return "Indique ton adresse.";
  if (!COMMUNES.includes(a.commune)) return "Choisis ta commune.";
  return null;
}
