# Cookies et connexion

LUX ne pose **aucun cookie de lui-même** (sa protection anti-robot passe par des champs cachés).
Vous décidez quoi stocker ; LUX fournit des outils facultatifs avec des réglages sûrs par défaut.

## Cookies

```tsx
// Dans une action de formulaire, `cookies` est fourni :
export async function action({ cookies }) {
  cookies.set("theme", "sombre", { maxAge: 365 * 24 * 3600 });
}

// Dans une page : lecture
import { cookies } from "@toufatech/lux/cookies";
export default function Page({ request }) {
  const theme = cookies(request).get("theme") ?? "clair";
}

// Dans une route API : lecture et écriture
export function POST(request) {
  const jar = cookies(request);
  jar.delete("theme");
  return jar.apply(Response.json({ ok: true }));
}
```

Par défaut, un cookie est :

| Réglage | Valeur | Pourquoi |
|---|---|---|
| `HttpOnly` | oui | Le JavaScript de la page ne peut pas le lire : un pirate ne peut pas le voler par XSS |
| `SameSite` | `Lax` | Un autre site ne peut pas l'utiliser pour agir à votre place (CSRF) |
| `Secure` | oui en HTTPS | Jamais envoyé en clair (désactivé sur `http://localhost` pour le développement) |
| `Path` | `/` | Valable sur tout le site |

### Cookies signés et chiffrés

```tsx
cookies.setSigned("panier", "42");        // lisible, mais toute modification est détectée
cookies.getSigned("panier");              // "42", ou undefined si modifié

cookies.setEncrypted("prefs", JSON.stringify(prefs));   // illisible ET non modifiable
cookies.getEncrypted("prefs");
```

La signature (HMAC-SHA256) et le chiffrement (AES-256-GCM) utilisent `LUX_SECRET`.

### Consentement (RGPD)

Les cookies **nécessaires** (session, panier, langue) n'ont pas besoin de consentement.
Ceux de **mesure d'audience** ou de **publicité** en ont besoin : ne les posez qu'après l'accord du
visiteur, et proposez « Refuser » aussi facilement que « Accepter ».

## Comptes et mots de passe

```tsx
import { hashPassword, verifyPassword } from "@toufatech/lux/auth";

// Inscription : on enregistre l'EMPREINTE, jamais le mot de passe.
const empreinte = await hashPassword(motDePasse);

// Connexion :
const ok = await verifyPassword(motDePasse, utilisateur.empreinte);
```

L'empreinte utilise **scrypt** avec un sel aléatoire (réglages recommandés par l'OWASP) :
même si votre base est volée, les mots de passe ne sont pas lisibles. La comparaison se fait
en temps constant.

## Sessions

```tsx
// app/connexion/page.tsx
import { redirect } from "@toufatech/lux";
import { verifyPassword, startSession, safeReturnTo } from "@toufatech/lux/auth";

export const rateLimit = { max: 5, window: 600 };   // 5 essais par 10 minutes

export async function action({ formData, cookies, request }) {
  const user = await trouverParEmail(String(formData.get("email")));
  if (!user || !(await verifyPassword(String(formData.get("mdp")), user.empreinte))) {
    return { erreur: "E-mail ou mot de passe incorrect." };   // même message dans les deux cas
  }
  startSession(cookies, { id: user.id, role: user.role });
  redirect(safeReturnTo(new URL(request.url).searchParams.get("retour"), "/compte"));
}
```

```tsx
// app/compte/page.tsx
import { requireSession } from "@toufatech/lux/auth";

export default async function Compte({ request }) {
  const session = requireSession(request);          // pas connecté → /connexion?retour=/compte
  const commandes = await lireCommandes(session.id);
  return <h1>Vos commandes ({commandes.length})</h1>;
}
```

```tsx
// Déconnexion
import { endSession } from "@toufatech/lux/auth";
export async function action({ cookies }) {
  endSession(cookies);
  redirect("/");
}
```

| Fonction | Rôle |
|---|---|
| `startSession(cookies, données, { maxAge })` | Ouvre la session (7 jours par défaut) |
| `getSession(request)` | Données de la session, ou `null` |
| `requireSession(request, { loginUrl, check })` | Session obligatoire, sinon redirection |
| `endSession(cookies)` | Déconnexion |
| `safeReturnTo(adresse)` | Adresse de retour sans risque de redirection vers un autre site |

La session est un cookie **chiffré** : le visiteur ne peut ni la lire ni la modifier (essayer de
changer son rôle en « admin » donne simplement « pas connecté »). Gardez-y le strict nécessaire
(identifiant, rôle). Pour pouvoir déconnecter quelqu'un à distance, stockez aussi un numéro de
session en base et vérifiez-le.

## Protéger toute une zone : `middleware.ts`

`app/middleware.ts` s'exécute **avant chaque page et chaque route API** :

```ts
// app/middleware.ts
import { getSession } from "@toufatech/lux/auth";
import type { MiddlewareArgs } from "@toufatech/lux";

export const matcher = ["/admin/*", "/api/admin/*"];   // facultatif : sinon, toutes les adresses

export default function middleware({ request, pathname }: MiddlewareArgs) {
  const session = getSession(request);
  if (session?.role !== "admin") {
    return Response.redirect(new URL(`/connexion?retour=${encodeURIComponent(pathname)}`, request.url), 303);
  }
  // rien renvoyé : la requête continue
}
```

Le `matcher` est comparé à l'adresse **normalisée** (décodée, sans `//`, `./`, `../`, majuscules
comprises). Écrire `//admin`, `/%61dmin` ou `/x/../admin` ne permet pas de passer à côté, alors
que Next.js a corrigé plusieurs failles de ce genre en 2025 et 2026.

Le middleware ne protège pas les fichiers de `public/`, qui sont toujours publics.

**Bon réflexe** : en plus du middleware, vérifiez la session dans chaque page et action
sensibles (`requireSession`). Deux contrôles valent mieux qu'un.

## Connexion avec Google, Apple, GitHub…

Utilisez le protocole OAuth / OpenID Connect avec une bibliothèque dédiée (par exemple `arctic`),
ou le service d'authentification de votre base (Supabase Auth, Firebase Auth). Une fois
l'utilisateur identifié, ouvrez la session LUX avec `startSession`.
