# Boutique LUX — modèle de site e-commerce

Vitrine, panier, commande en 4 étapes, paiement Stripe, pages légales. Fonctionne **même sans JavaScript**.

## Lancer

```bash
# depuis la racine du dépôt LUX
npm run boutique        # http://localhost:3000
```

Sans clé Stripe, la boutique est en **mode démo** : le paiement est simulé.

## Brancher Stripe

1. Copie `.env.example` en `.env`.
2. Mets ta clé **de test** `STRIPE_SECRET_KEY=sk_test_…` (tableau de bord Stripe → Développeurs).
3. Crée un webhook vers `https://ton-site/api/webhooks/stripe` (événement `checkout.session.completed`) et mets son secret dans `STRIPE_WEBHOOK_SECRET`.
4. En local : `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.

La clé live (`sk_live_…`) est refusée hors production.

## À compléter avant la mise en ligne

- Pages légales : tout ce qui est surligné en jaune (SIREN, adresse, hébergeur, médiateur…), à faire valider.
- Mention TVA : à confirmer par ton comptable.
- Catalogue, panier et commandes sont en mémoire : à brancher sur une base (Supabase, Prisma…) dans `lib/*.server.ts`.
- Photos : remplace les visuels de `public/images/produits/`.
- E-mails : l'envoi de la confirmation de commande est à brancher (ex. `lib/email.server.ts` avec Nodemailer ou Resend).

Organisation des fichiers : voir [docs/ou-ranger.md](../../docs/ou-ranger.md).
