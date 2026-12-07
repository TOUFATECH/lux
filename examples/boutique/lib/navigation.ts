// Liens du menu et du pied de page : un seul endroit à modifier.

export const MENU = [
  { href: "/", label: "Accueil" },
  { href: "/produits", label: "Produits" },
  { href: "/produits?categorie=telephones", label: "Téléphones" },
  { href: "/produits?categorie=internet", label: "Internet" },
];

export const LEGAL = [
  { href: "/cgv", label: "CGV" },
  { href: "/retractation", label: "Rétractation" },
  { href: "/mentions-legales", label: "Mentions légales" },
  { href: "/confidentialite", label: "Confidentialité" },
];

/** Vrai si le lien correspond à la page affichée (pour aria-current). */
export const estActif = (href: string, pathname: string) =>
  href === "/" ? pathname === "/" : pathname === href.split("?")[0] || pathname.startsWith(href.split("?")[0] + "/");
