# Fichiers envoyés et téléchargés

## Recevoir un fichier

```tsx
// app/candidature/page.tsx
import { readUpload } from "@toufatech/lux/files";

export async function action({ formData }) {
  const cv = await readUpload(formData.get("cv"), { accept: ["pdf", "docx"], maxSize: "5 Mo" });
  if (!cv.ok) return { erreur: cv.error };
  await stocker(`cv/${cv.name}`, cv.bytes);    // nom aléatoire et sûr
  return { envoye: true, nom: cv.originalName };
}

export default ({ actionData }) => (
  <form method="post" enctype="multipart/form-data">
    {actionData?.erreur && <p role="alert">{actionData.erreur}</p>}
    <input type="file" name="cv" accept=".pdf,.docx" required />
    <button>Envoyer</button>
  </form>
);
```

`readUpload` renvoie soit `{ ok: false, error }` (message prêt à afficher), soit :

| Champ | Contenu |
|---|---|
| `bytes` | Le contenu (`Uint8Array`) |
| `name` | Nom **aléatoire** à utiliser pour l'enregistrer, ex. `Xk3…9p.pdf` |
| `originalName` | Nom donné par le visiteur, nettoyé (pour l'afficher seulement) |
| `ext`, `mime`, `kind` | Le **vrai** type, lu dans le contenu |
| `size` | Taille en octets |

### Pourquoi c'est sûr

- Le type est lu dans les **premiers octets du fichier**, pas dans son nom ni dans ce que dit le
  navigateur : un « photo.jpg » qui contient en réalité un script est refusé.
- Les fichiers texte contenant du HTML ou du SVG sont refusés (ils pourraient exécuter du script).
- Le nom du visiteur n'est **jamais** utilisé pour écrire sur le disque (pas de `../../`).
- La taille est limitée (10 Mo par défaut, et `server.maxBodySize` pour toute la requête).

### Familles acceptées (`accept`)

| Famille | Formats reconnus |
|---|---|
| `image` | JPEG, PNG, GIF, WebP, AVIF, HEIC (iPhone) |
| `video` | MP4, MOV, WebM |
| `audio` | MP3, M4A, WAV, OGG, FLAC |
| `pdf` | PDF |
| `document` | DOCX, XLSX, PPTX, ODT, ODS |
| `archive` | ZIP |
| `text` | TXT, CSV, MD |

Vous pouvez aussi lister des extensions : `accept: ["pdf", "jpg", "png"]`.

### Où stocker ?

- **Fichiers publics** (photos de produits) : un stockage objet (Cloudflare R2, Supabase Storage,
  S3) ou, sur votre serveur, un dossier hors de `public/` servi par une route.
- **Fichiers privés** (CV, pièces d'identité) : jamais dans `public/`. Servez-les par une route
  API qui vérifie la session.

## Proposer un téléchargement

```ts
// app/api/factures/[id]/route.ts
import { requireSession } from "@toufatech/lux/auth";
import { download } from "@toufatech/lux/files";

export async function GET(request, { params }) {
  const session = requireSession(request);
  const facture = await lireFacture(params.id, session.id);   // vérifie que c'est bien SA facture
  if (!facture) return new Response("Introuvable", { status: 404 });
  return download(facture.pdf, { name: `Facture ${facture.numero}.pdf` });
}
```

`download` :

- propose le bon nom, **accents compris** (« Facture n°42 — été.pdf ») ;
- devine le type depuis le contenu ;
- interdit tout script si le fichier est ouvert dans le navigateur ;
- empêche la mise en cache par défaut (document personnel). `cache: "public, max-age=86400"` pour un fichier public.

`inline: true` ouvre le fichier dans le navigateur (PDF, image) au lieu de le télécharger.
