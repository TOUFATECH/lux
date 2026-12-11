// Corail : le vocabulaire. Une seule liste sert au compilateur, aux propositions automatiques
// de l'éditeur (formation, VS Code) et à la documentation : les trois disent toujours la même chose.

/** Couleurs du thème. Chacune devient une variable CSS (--corail-lagon…) qu'un bloc `couleurs` peut changer.
 *  Choisies pour être lisibles ensemble : texte blanc sur lagon, corail ou nuit, lagon sur sable ou
 *  lagon-clair, nuit sur sable… passent tous le seuil d'accessibilité (contraste 4,5). */
export const COULEURS: Record<string, string> = {
  lagon: "#0C7271",
  "lagon-fonce": "#0A5E5D",
  "lagon-clair": "#EDF6F5",
  corail: "#D62839",
  "corail-fonce": "#B3202B",
  "corail-clair": "#FDE7E9",
  sable: "#F4EBD9",
  soleil: "#F2B33D",
  nuit: "#13232B",
  gris: "#5B6B68",
  "gris-clair": "#E6ECEB",
  blanc: "#FFFFFF",
  noir: "#000000",
};

/** Échelle des espaces : 0 à 8 (0, 4, 8, 12, 16, 24, 32, 48, 64 px). */
export const ESPACES = ["0", ".25rem", ".5rem", ".75rem", "1rem", "1.5rem", "2rem", "3rem", "4rem"];

export const TAILLES: Record<string, string> = {
  petit: ".875rem",
  normal: "1rem",
  grand: "1.25rem",
  titre: "clamp(1.6rem, 4vw, 2.4rem)",
  geant: "clamp(2rem, 6vw, 3.5rem)",
};

export const ARRONDIS: Record<string, string> = { petit: ".375rem", moyen: ".75rem", grand: "1.25rem", rond: "999px" };

export const OMBRES: Record<string, string> = {
  douce: "0 1px 2px rgba(19,35,43,.06), 0 4px 14px rgba(19,35,43,.08)",
  forte: "0 6px 16px rgba(19,35,43,.12), 0 18px 40px rgba(19,35,43,.16)",
};

export const POLICES: Record<string, string> = {
  systeme: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};

/** États : un bloc imbriqué qui porte un de ces noms s'applique dans cette situation. */
export const ETATS: Record<string, { quand: string; aide: string }> = {
  survol: { quand: ":hover", aide: "quand la souris passe dessus" },
  focus: { quand: ":focus-visible", aide: "quand on y arrive au clavier" },
  appui: { quand: ":active", aide: "pendant le clic ou l'appui" },
  desactive: { quand: ":disabled", aide: "quand il est désactivé (disabled)" },
  actif: { quand: "[aria-current=\"page\"]", aide: "lien de la page en cours (aria-current=\"page\")" },
  mobile: { quand: "@media (max-width: 640px)", aide: "sur téléphone (640 px de large au plus)" },
  tablette: { quand: "@media (min-width: 641px) and (max-width: 1023px)", aide: "sur tablette" },
  ordi: { quand: "@media (min-width: 1024px)", aide: "sur ordinateur (1024 px et plus)" },
  sombre: { quand: "@media (prefers-color-scheme: dark)", aide: "quand l'appareil est en mode sombre" },
};

export type Sorte = "couleur" | "espace" | "taille" | "arrondi" | "ombre" | "police" | "mesure" | "nombre" | "drapeau" | "balise" | "apparition" | "ratio";

/** Animations d'apparition : l'élément arrive en douceur quand il entre à l'écran. */
export const APPARITIONS: Record<string, { de: string; aide: string }> = {
  bas: { de: "opacity:0;translate:0 28px", aide: "monte depuis le bas (par défaut)" },
  gauche: { de: "opacity:0;translate:-28px 0", aide: "arrive de la gauche" },
  droite: { de: "opacity:0;translate:28px 0", aide: "arrive de la droite" },
  zoom: { de: "opacity:0;scale:.94", aide: "grandit légèrement" },
  fondu: { de: "opacity:0", aide: "apparaît en fondu" },
};

/** Les mots de Corail. `valeurs` : ce que l'éditeur propose après le mot. */
export const MOTS: Record<string, { aide: string; sorte: Sorte; exemple: string }> = {
  fond: { aide: "couleur du fond", sorte: "couleur", exemple: "fond lagon" },
  texte: { aide: "couleur du texte", sorte: "couleur", exemple: "texte blanc" },
  bord: { aide: "bordure fine de cette couleur", sorte: "couleur", exemple: "bord gris-clair" },
  arrondi: { aide: "coins arrondis (petit, moyen, grand, rond)", sorte: "arrondi", exemple: "arrondi" },
  espace: { aide: "espace intérieur (0 à 8)", sorte: "espace", exemple: "espace 4" },
  marge: { aide: "espace extérieur (0 à 8)", sorte: "espace", exemple: "marge 0 0 4" },
  ecart: { aide: "écart entre les éléments à l'intérieur (0 à 8)", sorte: "espace", exemple: "ecart 3" },
  taille: { aide: "taille du texte (petit, normal, grand, titre, geant)", sorte: "taille", exemple: "taille titre" },
  gras: { aide: "texte en gras", sorte: "drapeau", exemple: "gras" },
  italique: { aide: "texte en italique", sorte: "drapeau", exemple: "italique" },
  majuscules: { aide: "texte en majuscules, un peu espacé", sorte: "drapeau", exemple: "majuscules" },
  centre: { aide: "texte centré", sorte: "drapeau", exemple: "centre" },
  police: { aide: "police (systeme, serif, mono ou un nom)", sorte: "police", exemple: "police serif" },
  largeur: { aide: "largeur maximale en px, centrée dans la page (ou « pleine »)", sorte: "mesure", exemple: "largeur 720" },
  hauteur: { aide: "hauteur minimale en px (ou « ecran »)", sorte: "mesure", exemple: "hauteur ecran" },
  ombre: { aide: "ombre portée (douce ou forte)", sorte: "ombre", exemple: "ombre douce" },
  grille: { aide: "grille qui passe seule de 1 à plusieurs colonnes (largeur mini d'une case en px)", sorte: "mesure", exemple: "grille 240" },
  rangee: { aide: "éléments côte à côte, qui passent à la ligne si besoin", sorte: "drapeau", exemple: "rangee" },
  pile: { aide: "éléments les uns sous les autres, espacés", sorte: "drapeau", exemple: "pile" },
  cache: { aide: "caché (utile dans « mobile » ou « ordi »)", sorte: "drapeau", exemple: "cache" },
  douceur: { aide: "changements de couleur en douceur (coupé si l'appareil réduit les animations)", sorte: "drapeau", exemple: "douceur" },
  cliquable: { aide: "curseur en forme de main", sorte: "drapeau", exemple: "cliquable" },
  opacite: { aide: "transparence de 0 à 1", sorte: "nombre", exemple: "opacite .8" },
  balise: { aide: "balise HTML du composant (a, section, h1…)", sorte: "balise", exemple: "balise a" },
  degrade: { aide: "fond en dégradé de 2 ou 3 couleurs", sorte: "couleur", exemple: "degrade lagon nuit" },
  apparition: { aide: "arrive en douceur quand il entre à l'écran (bas, gauche, droite, zoom, fondu)", sorte: "apparition", exemple: "apparition" },
  monte: { aide: "se soulève de N px (dans « survol » : effet carte qui se lève)", sorte: "nombre", exemple: "monte 6" },
  grossit: { aide: "grossit de N % (dans « survol » : effet zoom)", sorte: "nombre", exemple: "grossit 4" },
  tourne: { aide: "tourne de N degrés", sorte: "nombre", exemple: "tourne 3" },
  collant: { aide: "reste collé en haut de l'écran quand on fait défiler (en-tête, menu)", sorte: "drapeau", exemple: "collant" },
  flou: { aide: "floute ce qui passe derrière (effet verre, avec un fond transparent)", sorte: "drapeau", exemple: "flou" },
  couvre: { aide: "l'image remplit tout son cadre, sans être déformée", sorte: "drapeau", exemple: "couvre" },
  ratio: { aide: "proportions largeur / hauteur (16/9, 4/3, 1/1)", sorte: "ratio", exemple: "ratio 4/3" },
  defile: { aide: "rangée qu'on fait glisser du doigt (carrousel), case par case", sorte: "drapeau", exemple: "defile" },
  rogne: { aide: "cache ce qui dépasse (image arrondie, zoom au survol)", sorte: "drapeau", exemple: "rogne" },
};

/** Balise donnée au composant selon le nom du bloc (sinon <div>, ou la ligne « balise »). */
export const BALISES: Record<string, string> = {
  bouton: "button", lien: "a", titre: "h2", "grand-titre": "h1", "sous-titre": "h3", paragraphe: "p",
  image: "img", liste: "ul", element: "li", champ: "input", zone: "textarea", choix: "select",
  formulaire: "form", etiquette: "label", entete: "header", pied: "footer", menu: "nav",
  section: "section", article: "article", principal: "main", tableau: "table", citation: "blockquote",
};

/** Blocs spéciaux en haut de fichier. */
export const SPECIAUX: Record<string, string> = {
  couleurs: "les couleurs de ta marque, une par ligne : « lagon #0E7C7B »",
  page: "le style de toute la page (fond, police, texte)",
};
