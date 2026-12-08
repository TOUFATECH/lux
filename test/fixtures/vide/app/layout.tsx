// Site de test minimal.
import type { LayoutProps } from "@toufatech/lux";

export default function Racine({ children }: LayoutProps) {
  return <main data-layout="racine">{children}</main>;
}
