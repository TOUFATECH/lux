"use client";
// Composant client en JavaScript pur, avec du JSX dans un fichier .js.
import { signal } from "@toufatech/lux";

export default function Horloge() {
  const heure = signal(new Date().toLocaleTimeString("fr-FR", { timeZone: "Indian/Mayotte" }));
  if (typeof window !== "undefined") {
    setInterval(() => (heure.value = new Date().toLocaleTimeString("fr-FR", { timeZone: "Indian/Mayotte" })), 1000);
  }
  return <p>Heure à Mayotte : <strong data-testid="heure">{heure}</strong></p>;
}
