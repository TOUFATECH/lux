// Tunnel d'achat : les étapes en haut, rien d'autre qui distrait.
import type { LayoutProps } from "@toufatech/lux";
import Etapes from "../../components/commande/Etapes";

export default function CommandeLayout({ children, pathname }: LayoutProps) {
  return (
    <>
      <Etapes pathname={pathname} />
      {children}
    </>
  );
}
