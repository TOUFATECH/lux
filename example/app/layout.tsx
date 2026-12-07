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

export default function RootLayout({ children }: LayoutProps) {
  return (
    <>
      <header>
        <strong>LUX</strong>
        <nav aria-label="Navigation principale">
          <a href="/">Accueil</a> · <a href="/blog/bonjour">Blog</a> · <a href="/a-propos">À propos</a>
        </nav>
      </header>
      <main>{children}</main>
      <footer>Propulsé par LUX — TOUFATECH</footer>
    </>
  );
}
