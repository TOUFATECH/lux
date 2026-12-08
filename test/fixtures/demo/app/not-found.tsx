// Page 404 personnalisée (utilise le layout racine).
export const metadata = { title: "Page introuvable", robots: "noindex" };

export default function NotFound() {
  return (
    <>
      <h1>404 — Page introuvable</h1>
      <p><a href="/">Retour à l'accueil</a></p>
    </>
  );
}
