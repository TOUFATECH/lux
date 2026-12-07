export const metadata = { title: "Mentions légales" };
export const cache = 3600;

export default function Mentions() {
  return (
    <article class="legal">
      <h1>Mentions légales</h1>
      <p class="a-completer">À compléter.</p>
      <p>Éditeur : <span class="a-completer">[dénomination, forme, capital, SIREN, RCS Mamoudzou, adresse, téléphone, e-mail]</span>.</p>
      <p>Directeur de la publication : <span class="a-completer">[nom]</span>.</p>
      <p>Hébergeur : <span class="a-completer">[nom, adresse, téléphone]</span>.</p>
    </article>
  );
}
