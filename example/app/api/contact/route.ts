// Route API : on exporte une fonction par méthode HTTP, comme dans Next.js.
// Request et Response sont les objets standards du Web.
import type { RateLimit } from "@toufatech/lux";

// Innovation LUX : 5 envois par minute et par adresse IP, au-delà → 429.
export const rateLimit: RateLimit = { max: 5, window: 60 };

export async function POST(req: Request) {
  let nom = "";
  try {
    const body = await req.json();
    nom = typeof body?.nom === "string" ? body.nom.trim().slice(0, 80) : "";
  } catch {
    return Response.json({ erreur: "JSON invalide." }, { status: 400 });
  }
  if (!nom) return Response.json({ erreur: "Le nom est obligatoire." }, { status: 422 });
  return Response.json({ message: `Merci ${nom}, message bien reçu !` });
}

export function GET() {
  return Response.json({ ok: true, date: new Date().toISOString() });
}
