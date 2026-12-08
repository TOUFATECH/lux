# Où ranger ses fichiers

Une règle : **le dossier où tu crées la page donne son adresse**. Le reste se range par rôle.

## Je veux… → je crée

| Je veux | Je crée |
|---|---|
| Une page `/tarifs` | `app/tarifs/page.tsx` |
| Une page par article ou produit | `app/blog/[slug]/page.tsx` |
| Un lien dans le menu | une ligne dans `lib/navigation.ts` |
| Des onglets sur plusieurs pages | `app/compte/layout.tsx` + une page par onglet |
| Marquer le lien ou l'onglet actif | `pathname` reçu par le layout → `aria-current="page"` |
| Du style pour une seule page | `app/tarifs/page.css`, importé dans sa `page.tsx` |
| Un bouton, une carte réutilisés | `components/ui/` |
| Un élément qui réagit aux clics | `components/…` avec `"use client"` |
| Lire la base, envoyer un e-mail, payer | `lib/xxx.server.ts` |
| Un formulaire | une `action()` dans la page (marche sans JS) ou `app/api/…/route.ts` |
| Un bouton en un clic (« Retirer ») | `<form method="post" lux-delay={0}>` |
| Lire un cookie | `request.headers.get("cookie")` dans la page, le layout, l'action ou la route |
| Ranger sans changer l'adresse | un dossier entre parenthèses : `app/(vitrine)/` |
| Une image | `public/images/` puis `<Image src="/images/x.jpg" alt="…" width height />` |
| Un réglage | `lux.config.ts` |
| Un secret (clé API, mot de passe) | `.env` (jamais sur GitHub) |

## Onglets

```tsx
// app/compte/layout.tsx : s'affiche sur /compte, /compte/profil, /compte/commandes
const ONGLETS = [["/compte", "Résumé"], ["/compte/profil", "Profil"], ["/compte/commandes", "Commandes"]];

export default function CompteLayout({ children, pathname }: LayoutProps) {
  return (
    <>
      <nav class="onglets">
        {ONGLETS.map(([href, label]) => <a href={href} aria-current={pathname === href ? "page" : undefined}>{label}</a>)}
      </nav>
      {children}
    </>
  );
}
```

## Cookies

LUX n'en dépose et n'en gère **aucun** : c'est ton code qui s'en occupe.

- **Lire** : `request.headers.get("cookie")` (pages, layouts, actions, routes API)
- **Écrire** : en-tête `Set-Cookie` d'une `Response` (action ou route API)
- **Conseillé** : `HttpOnly; SameSite=Lax; Path=/`, et `Secure` quand `new URL(request.url).protocol === "https:"` (Safari refuse un cookie Secure en HTTP, même en local)
- **Jamais** de donnée sensible dans le cookie : un identifiant aléatoire, le reste sur le serveur

⚠️ Une page en cache (`export const cache`) ne doit pas lire la requête, ni son layout. LUX Check le signale, et LUX annule automatiquement la mise en cache si ça arrive. Pour un compteur de panier dans l'en-tête : un îlot qui interroge une route API (voir la boutique).

## Exemple complet : une boutique en ligne

Organisation conseillée (c'est aussi celle de la boutique de test de LUX, vérifiée de bout en bout) :

```
boutique/
├── app/
│   ├── layout.tsx                    en-tête (menu actif via pathname) + pied
│   ├── page.tsx                      /  (en cache)
│   ├── (vitrine)/
│   │   ├── produits/page.tsx         /produits?categorie=…  (en cache)
│   │   ├── produits/[slug]/page.tsx  fiche + « Ajouter au panier » (action)
│   │   └── panier/page.tsx           lit le cookie → jamais en cache
│   ├── commande/
│   │   ├── layout.tsx                étapes 1-2-3-4
│   │   ├── livraison/  paiement/  confirmation/
│   ├── (legal)/  cgv/  retractation/  mentions-legales/  confidentialite/
│   └── api/
│       ├── panier/route.ts           nombre d'articles (pour l'icône)
│       └── webhooks/stripe/route.ts  la commande devient « payée » ici
├── components/
│   ├── layout/    Header  Footer
│   ├── produit/   CarteProduit  Prix
│   ├── panier/    IconePanier ("use client")
│   └── commande/  Etapes
├── lib/
│   ├── navigation.ts  prix.ts               (sans secret)
│   ├── produits.server.ts                   catalogue : les prix font foi ICI
│   ├── panier.server.ts                     cookie + contenu du panier
│   ├── commandes.server.ts  paiement.server.ts
├── public/images/produits/
├── lux.config.ts
└── .env.example                             STRIPE_SECRET_KEY, LUX_SECRET…
```

Règles d'une boutique :
1. **Prix toujours relus sur le serveur**, jamais ceux envoyés par le navigateur.
2. **Paiement chez Stripe** (aucune carte sur ton serveur) ; la commande devient payée par le **webhook signé**, pas par la page de confirmation.
3. **Cache seulement sur la vitrine** ; jamais panier, compte, commande.
4. **Limites** (`rateLimit`) sur livraison et paiement (fraude).
5. **Pages légales** : CGV, rétractation 14 jours, mentions, confidentialité.
