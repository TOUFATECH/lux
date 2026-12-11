# Corail : le style en mots simples

Corail est le style de LUX. On écrit le style d'un site en **mots simples**, dans un fichier
`.corail`, sans accolades ni points-virgules. Chaque bloc devient à la fois une **classe CSS** et un
**composant prêt à l'emploi**.

```text
// app/accueil.corail
bouton
  fond lagon
  texte blanc
  espace 2 4
  arrondi
  survol
    fond lagon-fonce
  contour
    fond transparent
    bord lagon
    texte lagon

carte
  espace 4
  ombre douce
  pile
```

```tsx
// app/page.tsx
import { Bouton, Carte } from "./accueil.corail";

export default function Accueil() {
  return (
    <Carte>
      <h1>Gîte de Moya</h1>
      <Bouton>Réserver</Bouton>
      <Bouton contour>Plus d'infos</Bouton>
    </Carte>
  );
}
```

Rien à installer : LUX reconnaît les fichiers `.corail` depuis la version 0.6.0.

## Pourquoi Corail

| | CSS | Sass / LESS | Tailwind | CSS-in-JS | **Corail** |
|---|---|---|---|---|---|
| Syntaxe | accolades, `;` | accolades, `;`, `$` | dizaines de classes par balise | objets JavaScript | **des mots, un par ligne** |
| Composant prêt à l'emploi | non | non | non | oui | **oui** |
| Variante | nouvelle classe à gérer | mixin | classes à répéter | code à écrire | **un mot : `<Bouton contour>`** |
| JavaScript envoyé pour le style | 0 | 0 | 0 | souvent 10 Ko et plus | **0** |
| Conflits entre fichiers | possibles | possibles | non | non | **non** (noms uniques) |
| Adapté au téléphone | media queries à écrire | idem | préfixes `md:` | idem | **`grille`, `pile`, `mobile`** |
| Contraste vérifié | non | non | non | non | **oui, à la compilation** |
| Valeur dangereuse (`url()`, `@import`…) | acceptée | acceptée | — | dépend | **refusée** |

Corail ne remplace pas CSS : il le **produit**. Le navigateur reçoit une feuille de style ordinaire,
réduite et mise en cache comme les autres. Rien ne s'exécute dans le navigateur pour le style.

## Écrire un fichier .corail

- Un **bloc** commence en début de ligne : son nom en minuscules, sans accent (`carte`, `carte-produit`).
- Ses **réglages** sont en dessous, décalés de **2 espaces** : un mot, puis sa valeur (`fond lagon`).
- Un bloc imbriqué qui porte le nom d'un **état** s'applique dans cette situation (`survol`, `mobile`…).
- Tout autre bloc imbriqué est une **variante** : `<Bouton contour>` l'active.
- Une variante peut avoir ses propres états (le survol du bouton contour, par exemple).
- `//` commence un commentaire.

Le composant prend le nom du bloc en majuscule (`carte-produit` → `<CarteProduit>`). Il accepte tous
les attributs HTML (`id`, `href`, `type`, `onClick`…) et des classes en plus (`class="large"`).

## Les mots

| Mot | Ce qu’il fait | Exemple |
|---|---|---|
| `fond` | couleur du fond | `fond lagon` |
| `texte` | couleur du texte | `texte blanc` |
| `bord` | bordure fine de cette couleur | `bord gris-clair` |
| `arrondi` | coins arrondis (petit, moyen, grand, rond) | `arrondi` |
| `espace` | espace intérieur (0 à 8) | `espace 4` |
| `marge` | espace extérieur (0 à 8) | `marge 0 0 4` |
| `ecart` | écart entre les éléments à l'intérieur (0 à 8) | `ecart 3` |
| `taille` | taille du texte (petit, normal, grand, titre, geant) | `taille titre` |
| `gras` | texte en gras | `gras` |
| `italique` | texte en italique | `italique` |
| `majuscules` | texte en majuscules, un peu espacé | `majuscules` |
| `centre` | texte centré | `centre` |
| `police` | police (systeme, serif, mono ou un nom) | `police serif` |
| `largeur` | largeur maximale en px, centrée dans la page (ou « pleine ») | `largeur 720` |
| `hauteur` | hauteur minimale en px (ou « ecran ») | `hauteur ecran` |
| `ombre` | ombre portée (douce ou forte) | `ombre douce` |
| `grille` | grille qui passe seule de 1 à plusieurs colonnes (largeur mini d'une case en px) | `grille 240` |
| `rangee` | éléments côte à côte, qui passent à la ligne si besoin | `rangee` |
| `pile` | éléments les uns sous les autres, espacés | `pile` |
| `cache` | caché (utile dans « mobile » ou « ordi ») | `cache` |
| `douceur` | changements de couleur en douceur (coupé si l'appareil réduit les animations) | `douceur` |
| `cliquable` | curseur en forme de main | `cliquable` |
| `opacite` | transparence de 0 à 1 | `opacite .8` |
| `balise` | balise HTML du composant (a, section, h1…) | `balise a` |
| `degrade` | fond en dégradé de 2 ou 3 couleurs | `degrade lagon nuit` |
| `apparition` | arrive en douceur quand il entre à l'écran (bas, gauche, droite, zoom, fondu) | `apparition` |
| `monte` | se soulève de N px (dans « survol » : effet carte qui se lève) | `monte 6` |
| `grossit` | grossit de N % (dans « survol » : effet zoom) | `grossit 4` |
| `tourne` | tourne de N degrés | `tourne 3` |
| `collant` | reste collé en haut de l'écran quand on fait défiler (en-tête, menu) | `collant` |
| `flou` | floute ce qui passe derrière (effet verre, avec un fond transparent) | `flou` |
| `couvre` | l'image remplit tout son cadre, sans être déformée | `couvre` |
| `ratio` | proportions largeur / hauteur (16/9, 4/3, 1/1) | `ratio 4/3` |
| `defile` | rangée qu'on fait glisser du doigt (carrousel), case par case | `defile` |
| `rogne` | cache ce qui dépasse (image arrondie, zoom au survol) | `rogne` |

**Espaces** : `0` à `8` valent 0, 4, 8, 12, 16, 24, 32, 48 et 64 px. Comme en CSS, 1 à 4 valeurs :
`espace 2 4` = 8 px en haut et en bas, 16 px à gauche et à droite. Une mesure marche aussi (`12px`, `1rem`).

**Mises en page** : `grille 240` fait des cases d'au moins 240 px. Sur un téléphone il n'y a qu'une
colonne, sur un écran large autant qu'il en tient : aucune media query à écrire. `rangee` met les
éléments côte à côte (ils passent à la ligne s'il le faut), `pile` les met les uns sous les autres
(c'est alors l'écart qui les espace : les marges des titres et paragraphes à l'intérieur sont retirées).

**Les propriétés CSS** restent disponibles telles quelles : `line-height 1.6`, `letter-spacing .02em`,
`aspect-ratio 16 / 9`…

## Animer et moderniser

Quelques mots suffisent pour un site vivant, sans une ligne de JavaScript :

```text
entete
  collant              // reste en haut pendant le défilement
  fond blanc 80        // blanc à 80 % …
  flou                 // … et ce qui passe derrière est flouté (effet verre)

hero
  degrade lagon nuit   // fond en dégradé
  apparition           // le contenu monte en douceur à l'arrivée

carte
  apparition zoom      // chaque carte apparaît quand elle entre à l'écran
  douceur
  rogne
  survol
    monte 6            // la carte se soulève…
    ombre forte        // … avec une ombre plus marquée

photo
  couvre               // l'image remplit son cadre sans être déformée
  ratio 4/3

rayon
  defile               // carrousel qu'on fait glisser du doigt
```

`apparition` se joue quand l'élément **entre à l'écran** dans les navigateurs qui le permettent
(Chrome, Edge, Safari récents), au chargement de la page dans les autres. Toutes les animations sont
coupées si l'appareil demande moins de mouvement (réglage d'accessibilité).

## Les états

| État | Quand |
|---|---|
| `survol` | quand la souris passe dessus |
| `focus` | quand on y arrive au clavier |
| `appui` | pendant le clic ou l'appui |
| `desactive` | quand il est désactivé (disabled) |
| `actif` | lien de la page en cours (aria-current="page") |
| `mobile` | sur téléphone (640 px de large au plus) |
| `tablette` | sur tablette |
| `ordi` | sur ordinateur (1024 px et plus) |
| `sombre` | quand l'appareil est en mode sombre |

```text
menu
  rangee
  mobile
    pile
```

## Les couleurs

| Nom | Couleur |
|---|---|
| `lagon` | `#0C7271` |
| `lagon-fonce` | `#0A5E5D` |
| `lagon-clair` | `#EDF6F5` |
| `corail` | `#D62839` |
| `corail-fonce` | `#B3202B` |
| `corail-clair` | `#FDE7E9` |
| `sable` | `#F4EBD9` |
| `soleil` | `#F2B33D` |
| `nuit` | `#13232B` |
| `gris` | `#5B6B68` |
| `gris-clair` | `#E6ECEB` |
| `blanc` | `#FFFFFF` |
| `noir` | `#000000` |

Ces couleurs sont choisies pour rester lisibles ensemble (texte blanc sur `lagon`, `corail` ou `nuit` ;
`lagon` ou `nuit` sur `sable` : contraste d'au moins 4,5).

Pour mettre les couleurs de votre marque, un bloc `couleurs` (une seule fois, par exemple dans
`app/theme.corail` importé par le layout) :

```text
// app/theme.corail
couleurs
  marque #0E7C7B
  accent #E63946
  sombre
    marque #7FD1B9

page
  fond sable
  police systeme
```

Les couleurs deviennent des variables CSS (`--corail-marque`) : changer une ligne change tout le site.
Le bloc `sombre` donne les couleurs du mode sombre. Le bloc `page` règle la page entière (`<body>`).
Une couleur `#hexadécimale` s'écrit aussi directement (`fond #FDE7E9`).

## La balise du composant

Le nom du bloc choisit la balise : `bouton` → `<button>`, `lien` → `<a>`, `titre` → `<h2>`, `grand-titre` → `<h1>`, `sous-titre` → `<h3>`, `paragraphe` → `<p>`, `image` → `<img>`, `liste` → `<ul>`, `element` → `<li>`, `champ` → `<input>`, `zone` → `<textarea>`, `choix` → `<select>`, `formulaire` → `<form>`, `etiquette` → `<label>`, `entete` → `<header>`, `pied` → `<footer>`, `menu` → `<nav>`, `section` → `<section>`, `article` → `<article>`, `principal` → `<main>`, `tableau` → `<table>`, `citation` → `<blockquote>`. Les autres blocs donnent une `<div>`.
Pour une autre balise : `balise a`, `balise section`, `balise h1`…

## Ce que Corail vérifie pour vous

- **Sécurité** : chaque valeur est contrôlée. `url()`, `@import`, `expression()`, `!important`,
  accolades, points-virgules et commentaires CSS sont refusés : un fichier `.corail` ne peut ni
  charger une ressource extérieure ni casser la feuille de style. Les balises `script`, `style`,
  `iframe`, `object`, `embed` sont interdites pour un composant.
- **Lisibilité** : quand un texte est trop peu contrasté sur son fond (moins de 4,5 selon les règles
  d'accessibilité WCAG), la compilation vous prévient, avec la ligne.
- **Clavier** : les boutons, liens et champs reçoivent un contour visible quand on y arrive au
  clavier (sauf si vous écrivez votre propre état `focus`).
- **Animations** : `douceur` est coupé si l'appareil demande moins d'animations.
- **Fautes** : un mot mal écrit arrête la compilation avec la ligne et le mot voulu
  (`mot inconnu « arondi » : voulais-tu dire « arrondi » ?`).

## Dans l'éditeur

À chaque compilation, LUX écrit à côté de `accueil.corail` un fichier `accueil.corail.d.ts`.
VS Code (et tout éditeur TypeScript) propose alors les composants du fichier et leurs variantes
pendant la frappe. Ce fichier est refait automatiquement : inutile de le modifier ou de l'envoyer sur
Git (il est dans le `.gitignore` des nouveaux projets).

En développement (`npm run dev`), modifier un `.corail` met la page à jour sans la recharger, tant
que la liste des blocs et des variantes ne change pas.

## Utiliser seulement les classes

L'import par défaut donne les noms de classes, pour du HTML écrit à la main :

```tsx
import styles from "./accueil.corail";

<a class={styles.bouton} href="/reserver">Réserver</a>
<a class={`${styles.bouton} ${styles["bouton-contour"]}`} href="/infos">Infos</a>
```
