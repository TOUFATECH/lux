"use client";
// Icône panier de l'en-tête : un îlot qui demande lui-même le nombre d'articles.
// Ainsi le layout ne lit pas les cookies, et les pages produits restent en cache
// sans qu'un client voie le panier d'un autre.
import { signal } from "@toufatech/lux";

export default function IconePanier() {
  const nombre = signal<number | null>(null);
  if (typeof window !== "undefined") {
    fetch("/api/panier", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((d) => (nombre.value = d.nombre))
      .catch(() => {});
  }
  return (
    <a href="/panier" class="icone-panier" aria-label={() => `Panier${nombre.value ? ` : ${nombre.value} article(s)` : ""}`}>
      🛒<span class="pastille" data-testid="nb-panier">{() => (nombre.value ? String(nombre.value) : "")}</span>
    </a>
  );
}
