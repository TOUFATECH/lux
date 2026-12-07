// Layout racine : enveloppe toutes les pages. LUX fournit <html>, <head> et <body>.
import type { LayoutProps, Metadata } from "@toufatech/lux";
import "./globals.css";

export const metadata: Metadata = {
  title: { template: "%s | {{titre}}", default: "{{titre}}" },
  description: "Site créé avec LUX.",
  icon: "/favicon.svg",
};

export default function RootLayout({ children }: LayoutProps) {
  return <main>{children}</main>;
}
