// Le dossier (site) est un groupe : il n'apparaît pas dans l'URL → /a-propos
import type { ActionArgs, PageProps, RateLimit } from "@toufatech/lux";

export const metadata = { title: "À propos", description: "LUX, le framework de TOUFATECH." };

// Innovation LUX : la page est gardée 60 s en cache mémoire (production).
export const cache = 60;
// Et l'action ci-dessous est limitée à 4 envois par minute et par IP.
export const rateLimit: RateLimit = { max: 4, window: 60 };

// Innovation LUX : action de formulaire dans la page. Fonctionne SANS JavaScript,
// avec protection CSRF automatique. Le résultat arrive dans actionData.
export async function action({ formData }: ActionArgs) {
  const email = String(formData.get("email") ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, message: "Adresse e-mail invalide." };
  // Ici : enregistrer l'e-mail en base (Supabase, Prisma…).
  return { ok: true, message: `Merci, ${email} est inscrit à la lettre d'info.` };
}

export default function APropos({ actionData }: PageProps<{}, { ok: boolean; message: string }>) {
  return (
    <>
      <h1>À propos</h1>
      <p>LUX est un framework web fait à Mayotte par TOUFATECH.</p>

      <section class="carte">
        <h2>Lettre d'info (action sans JavaScript)</h2>
        <form method="post">
          <label for="email">E-mail</label>{" "}
          <input id="email" name="email" type="email" required autocomplete="email" />{" "}
          <button type="submit">S'inscrire</button>
        </form>
        {actionData && <p role="status" data-testid="action">{actionData.message}</p>}
      </section>
    </>
  );
}
