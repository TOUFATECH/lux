"use client";
// Composant interactif : rendu par le serveur, puis activé dans le navigateur.
// signal = valeur qui met à jour l'affichage toute seule quand elle change.
import { signal } from "@toufatech/lux";

export default function Compteur({ depart = 0 }: { depart?: number }) {
  const total = signal(depart);
  return (
    <p>
      <button type="button" onClick={() => total.value++}>Clics : {total}</button>
    </p>
  );
}
