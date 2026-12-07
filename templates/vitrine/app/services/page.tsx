// Page /services : générée une fois, puis servie depuis le cache.
import { SERVICES } from "../../lib/services";

export const metadata = { title: "Services", description: "Le détail de nos services." };
export const cache = 3600;

export default async function Services() {
  return (
    <>
      <h1>Services</h1>
      {SERVICES.map((s) => (
        <section class="carte">
          <h2>{s.titre}</h2>
          <p>{s.texte}</p>
        </section>
      ))}
      <p><a class="bouton" href="/contact">Nous contacter</a></p>
    </>
  );
}
