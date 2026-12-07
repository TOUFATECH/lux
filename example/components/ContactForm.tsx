"use client";
// Formulaire qui appelle la route API /api/contact avec fetch.
import { signal } from "@toufatech/lux";

export default function ContactForm() {
  const nom = signal("");
  const message = signal("");
  const envoi = signal(false);

  async function onSubmit(e: Event) {
    e.preventDefault();
    envoi.value = true;
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nom: nom.value }),
      });
      const data = await res.json().catch(() => ({ erreur: `Erreur ${res.status}, réessaie.` }));
      message.value = res.ok ? data.message : data.erreur;
    } catch {
      message.value = "Le serveur ne répond pas.";
    } finally {
      envoi.value = false;
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <label for="nom">Ton nom</label>{" "}
      <input id="nom" name="nom" value={nom} onInput={(e: Event) => (nom.value = (e.target as HTMLInputElement).value)} />{" "}
      <button type="submit" disabled={envoi}>{() => (envoi.value ? "Envoi…" : "Envoyer")}</button>
      <p role="status" data-testid="reponse">{message}</p>
    </form>
  );
}
