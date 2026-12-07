// Layout racine : en-tête, menu et pied de page communs à toutes les pages.
import type { LayoutProps, Metadata } from "@toufatech/lux";
import "./globals.css";

export const metadata: Metadata = {
  title: { template: "%s | {{titre}}", default: "{{titre}}" },
  description: "Présentation de nos services.",
  icon: "/favicon.svg",
};

// Liens du menu : le lien de la page affichée est souligné (aria-current).
const MENU = [
  ["/", "Accueil"],
  ["/services", "Services"],
  ["/contact", "Contact"],
];

export default function RootLayout({ children, pathname }: LayoutProps) {
  return (
    <>
      <a class="passer" href="#contenu">Aller au contenu</a>
      <header>
        <a class="logo" href="/">{{titre}}</a>
        <nav aria-label="Navigation principale">
          {MENU.map(([href, label]) => (
            <a href={href} aria-current={pathname === href ? "page" : undefined}>{label}</a>
          ))}
        </nav>
      </header>
      <main id="contenu">{children}</main>
      <footer>
        <span>© {new Date().getFullYear()} {{titre}}</span>
        <a href="/mentions-legales">Mentions légales</a>
      </footer>
    </>
  );
}
