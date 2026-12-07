// Page /contact : formulaire qui marche même sans JavaScript.
// LUX Shield le protège tout seul : piège invisible anti-robot, délai minimal, jeton signé, limite de débit.
import type { ActionArgs, PageProps } from "@toufatech/lux";
import { envoyer, verifier, type Message } from "../../lib/contact.server";

export const metadata = { title: "Contact" };

type Retour = { erreur?: string; envoye?: boolean; saisie?: Partial<Message> };

export async function action({ formData }: ActionArgs): Promise<Retour> {
  const m: Message = {
    nom: String(formData.get("nom") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim(),
    texte: String(formData.get("texte") ?? "").trim(),
  };
  const erreur = verifier(m);
  if (erreur) return { erreur, saisie: m };
  await envoyer(m);
  return { envoye: true };
}

export default async function Contact({ actionData }: PageProps<{}, Retour>) {
  if (actionData?.envoye) {
    return (<><h1>Merci !</h1><p role="status">Ton message est bien parti. On te répond rapidement.</p></>);
  }
  const s = actionData?.saisie ?? {};
  return (
    <>
      <h1>Contact</h1>
      {actionData?.erreur && <p class="erreur" role="alert">{actionData.erreur}</p>}
      <form method="post" class="formulaire">
        <label for="nom">Nom</label>
        <input id="nom" name="nom" autocomplete="name" required maxlength="80" value={s.nom ?? ""} />
        <label for="email">E-mail</label>
        <input id="email" name="email" type="email" autocomplete="email" required maxlength="200" value={s.email ?? ""} />
        <label for="texte">Message</label>
        <textarea id="texte" name="texte" rows="6" required minlength="10" maxlength="5000">{s.texte ?? ""}</textarea>
        <button type="submit">Envoyer</button>
      </form>
    </>
  );
}
