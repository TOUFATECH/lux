// Layout racine : en-tête + pied de page sur toutes les pages.
// Il n'utilise que `pathname` (pas `request`) : les pages vitrine restent en cache.
import type { LayoutProps, Metadata } from "@toufatech/lux";
import Header from "../components/layout/Header";
import Footer from "../components/layout/Footer";
import "./globals.css";

export const metadata: Metadata = {
  title: { template: "%s | ToufaShop", default: "ToufaShop — high-tech à Mayotte" },
  description: "iPhone, Starlink et accessoires livrés partout à Mayotte.",
  icon: "/favicon.svg",
};

export default function RootLayout({ children, pathname }: LayoutProps) {
  return (
    <>
      <Header pathname={pathname} />
      <main>{children}</main>
      <Footer />
    </>
  );
}
