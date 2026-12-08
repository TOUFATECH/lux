# Routes API

Une route API renvoie des **données** (souvent du JSON) au lieu d'une page : pour un îlot qui
charge des données, une appli mobile, un webhook de paiement…

```ts
// app/api/avis/route.ts  →  /api/avis
export async function GET() {
  return Response.json(await lireAvis());
}

export async function POST(request: Request) {
  const avis = await request.json();
  if (!avis.texte) return Response.json({ erreur: "Texte manquant" }, { status: 400 });
  await enregistrerAvis(avis);
  return Response.json({ ok: true }, { status: 201 });
}
```

- Une fonction par méthode : `GET`, `POST`, `PUT`, `PATCH`, `DELETE` (et `HEAD`, `OPTIONS`).
- Entrée : une `Request` standard. Sortie : une `Response` standard (les mêmes que dans le navigateur).
- Le deuxième argument contient les morceaux dynamiques : `GET(request, { params })`.

## Protections incluses

- **Anti-CSRF** : un autre site ne peut pas écrire (`POST`, `PUT`…) dans vos routes.
  Pour une API publique appelée par d'autres sites : `export const cors = true;`.
- **Limite d'appels** par visiteur : `export const rateLimit = { max: 30, window: 60 };`
  (réponse 429 en JSON avec `Retry-After`).
- **Taille maximale** du corps : 10 Mo par défaut (`server.maxBodySize`).

## Cookies dans une route API

```ts
import { cookies } from "@toufatech/lux/cookies";

export async function POST(request: Request) {
  const jar = cookies(request);
  jar.set("langue", "fr", { maxAge: 365 * 24 * 3600 });
  return jar.apply(Response.json({ ok: true }));
}
```

## Réponses en continu (IA, progression)

```ts
export function GET() {
  const flux = new ReadableStream({ /* … */ });
  return new Response(flux, { headers: { "Content-Type": "text/event-stream" } });
}
```

Les réponses `text/event-stream` sont envoyées au fil de l'eau.

## Téléchargement d'un fichier

```ts
import { download } from "@toufatech/lux/files";

export async function GET(request, { params }) {
  return download(await genererFacture(params.id), { name: `Facture ${params.id}.pdf` });
}
```

Voir [Fichiers](fichiers.md).

## Webhook (Stripe, etc.)

Un webhook est appelé par un autre site : il n'a pas d'en-tête `Origin` du navigateur, il passe
donc la protection CSRF. **Vérifiez toujours sa signature** avec la bibliothèque du service
(ex. `stripe.webhooks.constructEvent`) avant de faire confiance à son contenu.
