// Webhook Stripe : c'est ICI que la commande devient « payée ».
// La signature est vérifiée : impossible de simuler un paiement.
import { marquerPayee } from "../../../../lib/commandes.server";
import { verifierWebhook } from "../../../../lib/paiement.server";
import { vider } from "../../../../lib/panier.server";

export const rateLimit = { max: 100, window: 60 };

export async function POST(request: Request) {
  const payload = await request.text();
  const ok = verifierWebhook(payload, request.headers.get("stripe-signature"), process.env.STRIPE_WEBHOOK_SECRET ?? "");
  if (!ok) return new Response("Signature invalide", { status: 400 });
  const event = JSON.parse(payload);
  if (event.type === "checkout.session.completed" && event.data?.object?.payment_status === "paid") {
    const cmd = marquerPayee(String(event.data.object.client_reference_id));
    if (cmd) vider(cmd.panierId);
  }
  return Response.json({ recu: true });
}
