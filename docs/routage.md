# Routage, pages et API

## Une URL = un dossier

| Fichier | URL |
|---|---|
| `app/page.tsx` | `/` |
| `app/a-propos/page.tsx` | `/a-propos` |
| `app/blog/[slug]/page.tsx` | `/blog/bonjour` → `params.slug = "bonjour"` |
| `app/docs/[...path]/page.tsx` | `/docs/a/b` → `params.path = ["a", "b"]` |
| `app/(site)/contact/page.tsx` | `/contact` (les parenthèses ne comptent pas) |
| `app/_interne/…` | ignoré (dossier privé) |
| `app/api/contact/route.ts` | route API `/api/contact` |

Priorité : segment fixe > `[dynamique]` > `[...attrape-tout]`.

## Page

```tsx
import { notFound, redirect, type PageProps } from "@toufatech/lux";

export const metadata = { title: "Accueil", description: "…" };

export default async function Page({ params, searchParams, request, pathname }: PageProps) {
  // request : requête standard (request.headers.get("cookie")…) ; pathname : "/blog/bonjour"
  const data = await lireLaBase();   // composant async, comme dans Next.js
  if (!data) notFound();             // page 404
  if (data.ancien) redirect("/nouveau", 308);
  return <h1>{data.titre}</h1>;
}
```

Exports possibles d'une page :

| Export | Rôle |
|---|---|
| `default` | Le composant de la page (peut être `async`) |
| `metadata` / `generateMetadata()` | Titre, description, Open Graph… |
| `generateStaticParams()` | Liste des URL dynamiques (pour le sitemap) |
| `action()` | Traitement d'un `<form method="post">` |
| `cache = 60` | HTML gardé 60 s en mémoire |
| `rateLimit = { max, window }` | Limite d'envois par IP |
| `csp = { … }` | Ajouts à la politique de sécurité de la page |

## Layout

```tsx
import type { LayoutProps, Metadata } from "@toufatech/lux";
import "./globals.css";

export const metadata: Metadata = { title: { template: "%s | Mon site", default: "Mon site" } };

export default function Layout({ children, pathname }: LayoutProps) {  // aussi : request
  return (<><header>…</header><main>{children}</main><footer>…</footer></>);
}
```

LUX génère lui-même `<html>`, `<head>` et `<body>` : le layout ne rend que le contenu.

## Action de formulaire (sans JavaScript)

```tsx
import type { ActionArgs, PageProps } from "@toufatech/lux";

export async function action({ formData }: ActionArgs) {
  const email = String(formData.get("email") ?? "");
  return { message: `Merci ${email}` };      // arrive dans actionData
}

export default function Page({ actionData }: PageProps) {
  return (
    <form method="post">                      {/* anti-bot ajouté automatiquement ; lux-delay={0} pour un bouton en un clic */}
      <input name="email" type="email" required />
      <button>S'inscrire</button>
      {actionData && <p>{actionData.message}</p>}
    </form>
  );
}
```

## Route API

```ts
import type { RateLimit } from "@toufatech/lux";

export const rateLimit: RateLimit = { max: 5, window: 60 };   // 5 envois/min/IP
// export const cors = true;  // seulement pour une API publique appelée par d'autres sites

export async function POST(req: Request) {
  const body = await req.json();
  // Les cookies sont gérés par ton code (LUX n'en dépose aucun) :
  const headers = new Headers({ "Set-Cookie": "vu=1; Path=/; Max-Age=3600; HttpOnly; Secure; SameSite=Lax" });
  return Response.json({ ok: true }, { headers });
}
```

Une fonction par méthode (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`). Entrée : `Request` standard. Sortie : `Response` standard.

## Ce que reçoivent les pages et layouts

| Prop | Page | Layout | Contenu |
|---|---|---|---|
| `params` | ✅ | ✅ | Segments dynamiques (`slug`…) |
| `searchParams` | ✅ | — | Paramètres `?a=1` |
| `pathname` | ✅ | ✅ | Chemin affiché, ex. `/compte/profil` (lien actif) |
| `request` | ✅ | ✅ | Requête standard : en-têtes, cookies, protocole réel (`https:` derrière un proxy de confiance) |
| `actionData` | ✅ | — | Résultat de l'action après un POST |
| `children` | — | ✅ | La page enveloppée |

`request` n'est construit que si ton code le lit (aucun coût sinon).
