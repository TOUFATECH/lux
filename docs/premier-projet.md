# Votre premier projet

En 15 minutes : une page d'accueil, une page de contact avec formulaire protégé, un bouton
interactif, puis la mise en ligne. Prérequis : [LUX installé](installation.md).

## 1. Créer le projet

```bash
npm create @toufatech/lux@latest mon-site
cd mon-site
npm run dev
```

Ouvrez **http://localhost:3000**. Laissez la commande tourner : chaque fois que vous
enregistrez un fichier, la page se met à jour toute seule. Si vous faites une erreur, elle
s'affiche dans le navigateur avec le fichier concerné ; corrigez, enregistrez, c'est reparti.

## 2. La mise en page commune

`app/layout.tsx` enveloppe toutes les pages. Ajoutons un menu :

```tsx
import type { LayoutProps } from "@toufatech/lux";
import "./globals.css";

export default function Racine({ children, pathname }: LayoutProps) {
  return (
    <>
      <header>
        <nav>
          <a href="/" aria-current={pathname === "/" ? "page" : undefined}>Accueil</a>
          <a href="/contact" aria-current={pathname === "/contact" ? "page" : undefined}>Contact</a>
        </nav>
      </header>
      <main>{children}</main>
    </>
  );
}
```

`pathname` est l'adresse affichée : pratique pour souligner le lien actif.

## 3. Une nouvelle page

Créez `app/contact/page.tsx` : l'adresse **/contact** existe aussitôt.

```tsx
import type { ActionArgs, PageProps } from "@toufatech/lux";

export const metadata = { title: "Contact" };

// Appelée quand le formulaire est envoyé (même si JavaScript est désactivé).
export async function action({ formData }: ActionArgs) {
  const email = String(formData.get("email") ?? "");
  if (!email.includes("@")) return { erreur: "Adresse e-mail invalide." };
  // … enregistrer, envoyer un e-mail …
  return { envoye: true };
}

export default function Contact({ actionData }: PageProps) {
  if (actionData?.envoye) return <p>Merci, message reçu !</p>;
  return (
    <form method="post">
      {actionData?.erreur && <p role="alert">{actionData.erreur}</p>}
      <label for="email">E-mail</label>
      <input id="email" name="email" type="email" required />
      <button>Envoyer</button>
    </form>
  );
}
```

Sans rien ajouter, ce formulaire est protégé : champ piège invisible pour les robots, délai
minimal, jeton signé, vérification de l'origine, limite d'envois.

## 4. Un élément interactif

Créez `components/Compteur.tsx` :

```tsx
"use client";
import { signal } from "@toufatech/lux";

export default function Compteur() {
  const n = signal(0);
  return <button onClick={() => n.value++}>J'aime ({n})</button>;
}
```

Et utilisez-le dans `app/page.tsx` :

```tsx
import Compteur from "../components/Compteur";

export default function Accueil() {
  return (
    <>
      <h1>Bienvenue</h1>
      <Compteur />
    </>
  );
}
```

Seul ce bouton charge du JavaScript (quelques centaines d'octets), au moment où il apparaît à l'écran.

## 5. Vérifier

```bash
npx lux doctor   # installation, réglages, clé secrète, port
npx lux check    # sécurité de votre code
```

## 6. Mettre en ligne

```bash
npm run build
npm start                     # votre serveur
# ou
docker compose up --build     # avec Docker
```

Pour Vercel, Cloudflare ou un hébergement simple : [Déploiement](deploiement.md).

## Et maintenant ?

- [Pages et adresses](pages.md) : pages dynamiques (`/produits/[id]`), 404, erreurs.
- [Composants interactifs](composants.md) : listes, conditions, formulaires réactifs.
- [Cookies et connexion](connexion.md) : comptes clients.
