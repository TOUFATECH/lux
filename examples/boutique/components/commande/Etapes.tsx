// Étapes du tunnel d'achat : l'étape en cours est marquée grâce à pathname.
const ETAPES = [
  { href: "/panier", label: "Panier" },
  { href: "/commande/livraison", label: "Livraison" },
  { href: "/commande/paiement", label: "Paiement" },
  { href: "/commande/confirmation", label: "Confirmation" },
];

export default function Etapes({ pathname }: { pathname: string }) {
  const actuelle = ETAPES.findIndex((e) => e.href === pathname);
  return (
    <ol class="etapes" aria-label="Étapes de la commande">
      {ETAPES.map((e, i) => (
        <li class={i < actuelle ? "faite" : i === actuelle ? "active" : ""} aria-current={i === actuelle ? "step" : undefined}>
          {i + 1}. {e.label}
        </li>
      ))}
    </ol>
  );
}
