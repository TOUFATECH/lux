"use client";
// Composant client : rendu côté serveur, puis rendu interactif dans le navigateur.
// Le JS n'est chargé que sur les pages qui l'utilisent, quand il devient visible.
import { signal, computed } from "@toufatech/lux";

export default function Counter({ start = 0 }: { start?: number }) {
  const count = signal(start);
  const double = computed(() => count.value * 2);
  return (
    <div>
      <p>
        Valeur : <strong data-testid="count">{count}</strong> — double : {double}
      </p>
      <button type="button" onClick={() => count.value--} aria-label="Diminuer">−</button>{" "}
      <button type="button" onClick={() => count.value++} aria-label="Augmenter">+</button>
    </div>
  );
}
