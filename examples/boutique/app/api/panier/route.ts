// Nombre d'articles pour l'icône panier (îlot de l'en-tête).
import { idPanier, lirePanier } from "../../../lib/panier.server";

export async function GET(request: Request) {
  const panier = await lirePanier(idPanier(request));
  return Response.json({ nombre: panier.nombre }, { headers: { "Cache-Control": "private, no-store" } });
}
