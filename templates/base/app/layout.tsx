// Mise en page commune à toutes les pages (en-tête, menu, pied de page…).
// LUX ajoute lui-même <html>, <head> et <body>.
import type { LayoutProps, Metadata } from "@toufatech/lux";
import "./globals.css";

export const metadata: Metadata = {
  title: { template: "%s | {{titre}}", default: "{{titre}}" },
  description: "",
  icon: "/favicon.svg",
};

export default function RootLayout({ children }: LayoutProps) {
  return <main>{children}</main>;
}
