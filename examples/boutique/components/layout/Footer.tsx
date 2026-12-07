import { LEGAL } from "../../lib/navigation";
import { MENTION_TVA } from "../../lib/prix";

export default function Footer() {
  return (
    <footer class="pied">
      <nav aria-label="Informations légales">{LEGAL.map((l) => <a href={l.href}>{l.label}</a>)}</nav>
      <p>Livraison dans toutes les communes de Mayotte · {MENTION_TVA}</p>
    </footer>
  );
}
