# Styles

> **Nouveau en 0.6.0 : [Corail](corail.md)**, le style de LUX en mots simples. Un fichier `.corail`
> donne à la fois le CSS et les composants (`<Bouton contour>`), sans rien installer.

## CSS

Importez un fichier CSS dans une page ou un layout :

```tsx
// app/layout.tsx
import "./globals.css";
```

LUX regroupe, réduit (minifie) et met en cache un an les feuilles de style. Une petite feuille
(moins de 10 Ko) est même écrite directement dans la page : zéro requête supplémentaire.
Chaque page ne reçoit que le CSS des fichiers qu'elle utilise.

En développement, **modifier un style met la page à jour sans la recharger** : un formulaire à
moitié rempli ou un menu ouvert restent tels quels.

## Sass et SCSS

```bash
npm install -D sass
```

```tsx
import "./globals.scss";
```

```scss
$rouge: #e63946;
.bouton {
  background: $rouge;
  &:hover { background: darken($rouge, 8%); }
}
```

`@use` et `@import` marchent, y compris depuis `node_modules`.

## LESS

```bash
npm install -D less
```

```tsx
import "./theme.less";
```

## Tailwind CSS (et tout outil PostCSS)

```bash
npm install -D tailwindcss @tailwindcss/postcss
```

```js
// postcss.config.mjs (à la racine du projet)
export default { plugins: { "@tailwindcss/postcss": {} } };
```

```css
/* app/globals.css */
@import "tailwindcss";
```

Dès qu'un `postcss.config.mjs` existe, LUX l'applique à tous vos fichiers CSS, Sass et LESS
(autoprefixer et les autres plugins PostCSS marchent de la même façon).

## CSS Modules

Un fichier `*.module.css` (ou `.module.scss`, `.module.less`) donne des noms de classes uniques,
sans conflit entre composants :

```css
/* components/Carte.module.css */
.carte { padding: 1rem; border-radius: 12px; }
```

```tsx
import styles from "./Carte.module.css";

export default function Carte() {
  return <div class={styles.carte}>…</div>;
}
```

## Styles dans le JSX

```tsx
<div style={{ marginTop: 16, color: "var(--accent)" }} />   {/* 16 → "16px" */}
<div class="carte mise-en-avant" />                          {/* class (ou className) */}
```

## Polices

Hébergez vos polices vous-même (plus rapide et conforme au RGPD : aucun appel à Google) :

```bash
npm install @fontsource/inter
```

```css
@import "@fontsource/inter/latin-400.css";
body { font-family: "Inter", system-ui, sans-serif; }
```
