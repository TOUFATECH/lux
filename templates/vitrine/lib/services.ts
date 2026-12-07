// Contenu des services : à remplacer par le tien (ou à lire depuis une base).
export interface Service {
  titre: string;
  texte: string;
}

export const SERVICES: Service[] = [
  { titre: "Conseil", texte: "On étudie ton besoin et on te propose la solution la plus simple." },
  { titre: "Réalisation", texte: "On s'occupe de tout, du premier rendez-vous à la livraison." },
  { titre: "Suivi", texte: "On reste disponibles après la livraison pour les évolutions." },
];
