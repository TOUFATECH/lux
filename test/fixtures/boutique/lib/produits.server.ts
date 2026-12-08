// Catalogue (ici en mémoire ; en vrai : Supabase, Prisma…).
// « .server.ts » : jamais envoyé au navigateur. Les prix font foi UNIQUEMENT ici.

export interface Produit {
  slug: string;
  nom: string;
  categorie: "telephones" | "internet" | "accessoires";
  prix: number; // centimes, octroi de mer inclus
  stock: number;
  image: string;
  description: string;
}

export const CATEGORIES: Record<Produit["categorie"], string> = {
  telephones: "Téléphones",
  internet: "Internet",
  accessoires: "Accessoires",
};

const PRODUITS: Produit[] = [
  { slug: "iphone-16", nom: "iPhone 16 128 Go", categorie: "telephones", prix: 109_900, stock: 5, image: "/images/produits/iphone-16.jpg", description: "Livré à Mayotte, garantie 1 an." },
  { slug: "iphone-16-pro", nom: "iPhone 16 Pro 256 Go", categorie: "telephones", prix: 149_900, stock: 2, image: "/images/produits/iphone-16-pro.jpg", description: "Écran 6,3 pouces, triple capteur photo." },
  { slug: "samsung-a55", nom: "Samsung Galaxy A55", categorie: "telephones", prix: 46_900, stock: 0, image: "/images/produits/samsung-a55.jpg", description: "Bon rapport qualité-prix, double SIM." },
  { slug: "starlink-standard", nom: "Kit Starlink Standard", categorie: "internet", prix: 44_900, stock: 8, image: "/images/produits/starlink-standard.jpg", description: "Internet haut débit partout à Mayotte." },
  { slug: "starlink-mini", nom: "Kit Starlink Mini", categorie: "internet", prix: 34_900, stock: 3, image: "/images/produits/starlink-mini.jpg", description: "Format compact, idéal en déplacement." },
  { slug: "coque-iphone", nom: "Coque iPhone renforcée", categorie: "accessoires", prix: 2_490, stock: 40, image: "/images/produits/coque-iphone.jpg", description: "Protection antichoc, bords relevés." },
];

export async function listerProduits(categorie?: string): Promise<Produit[]> {
  return categorie ? PRODUITS.filter((p) => p.categorie === categorie) : PRODUITS;
}

export async function trouverProduit(slug: string): Promise<Produit | undefined> {
  return PRODUITS.find((p) => p.slug === slug);
}
