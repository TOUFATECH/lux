// En-tête : logo, menu (lien actif grâce à pathname), icône panier (îlot).
import { MENU, estActif } from "../../lib/navigation";
import IconePanier from "../panier/IconePanier";

export default function Header({ pathname }: { pathname: string }) {
  return (
    <header class="entete">
      <a href="/" class="logo">TOUFA<span>SHOP</span></a>
      <nav aria-label="Menu principal">
        {MENU.map((l) => (
          <a href={l.href} aria-current={estActif(l.href, pathname) && !l.href.includes("?") ? "page" : undefined}>{l.label}</a>
        ))}
      </nav>
      <IconePanier lux-load="eager" />
    </header>
  );
}
