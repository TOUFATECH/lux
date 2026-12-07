// Traitement des messages de contact. « .server.ts » : ce fichier n'est jamais envoyé au navigateur.
export interface Message {
  nom: string;
  email: string;
  texte: string;
}

/** Vérifie le formulaire ; renvoie un message d'erreur ou null. */
export function verifier(m: Message): string | null {
  if (m.nom.length < 2 || m.nom.length > 80) return "Indique ton nom.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email) || m.email.length > 200) return "Adresse e-mail invalide.";
  if (m.texte.length < 10 || m.texte.length > 5000) return "Ton message doit faire entre 10 et 5 000 caractères.";
  return null;
}

/** Envoie le message. À brancher sur ton service d'e-mail (SMTP, Resend, Brevo…). */
export async function envoyer(m: Message): Promise<void> {
  // Exemple : await fetch("https://api.ton-service.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.CLE_EMAIL}` }, body: JSON.stringify(m) });
  console.log(`[contact] message de ${m.nom} <${m.email}> (${m.texte.length} caractères)`);
}
