// Layout racine : enveloppe toutes les pages (comme app/layout.tsx dans Next.js).
// LUX fournit lui-même <html>, <head> et <body> : le layout ne rend que le contenu.
import type { LayoutProps, Metadata } from "@toufatech/lux";
import "./globals.css";

export const metadata: Metadata = {
  title: { template: "%s | LUX", default: "LUX — démo" },
  description: "Appli d'exemple du framework LUX.",
  lang: "fr",
  icon: "/favicon.svg",
};

// Liens du menu ; le lien de la page affichée est marqué grâce à pathname.
const MENU = [
  ["/", "Accueil"],
  ["/blog/bonjour", "Blog"],
  ["/javascript", "JavaScript"],
  ["/a-propos", "À propos"],
];

export default function RootLayout({ children, pathname }: LayoutProps) {
  return (
    <>
      <header>
        <strong>LUX</strong>
        <nav aria-label="Navigation principale">
          {MENU.map(([href, label]) => (
            <a href={href} aria-current={(href === "/" ? pathname === "/" : pathname.startsWith(href.split("/").slice(0, 2).join("/"))) ? "page" : undefined}>{label}</a>
          ))}
        </nav>
      </header>
      <main>{children}</main>
      <footer>Propulsé par LUX — TOUFATECH</footer>
    </>
  );
}
