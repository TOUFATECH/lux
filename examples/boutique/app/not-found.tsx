export const metadata = { title: "Page introuvable", robots: "noindex" };

export default function NotFound() {
  return (
    <div class="introuvable">
      <h1>Page introuvable</h1>
      <p>Cette page n'existe pas ou a été déplacée. Le produit que tu cherches est peut-être dans le catalogue.</p>
      <p><a class="bouton" href="/produits">Voir les produits</a> <a class="retour" href="/">Retour à l'accueil</a></p>
    </div>
  );
}
