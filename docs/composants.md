# Composants interactifs

## Serveur par défaut, interactif sur demande

Un composant est préparé **sur le serveur** et n'envoie **aucun JavaScript** au navigateur.
Écrivez `"use client"` en première ligne pour le rendre interactif : on l'appelle un **îlot**.

```tsx
"use client";
import { signal, computed } from "@toufatech/lux";

export default function Quantite({ prix }: { prix: number }) {
  const qte = signal(1);                          // valeur qui change
  const total = computed(() => qte.value * prix); // valeur calculée
  return (
    <p>
      <button onClick={() => qte.value--} disabled={() => qte.value <= 1}>−</button>
      {qte}
      <button onClick={() => qte.value++}>+</button>
      Total : {total} €
    </p>
  );
}
```

Quand `qte` change, **seuls** le nombre et le total sont mis à jour dans la page : rien
d'autre n'est redessiné.

## Les signaux

| Outil | Rôle | Équivalent Vue |
|---|---|---|
| `signal(v)` | Valeur qui change, lue et écrite avec `.value` | `ref()` |
| `computed(() => …)` | Valeur calculée, mise à jour toute seule | `computed()` |
| `effect(() => …)` | Code relancé quand une valeur lue change | `watchEffect()` |
| `batch(() => …)` | Plusieurs changements, une seule mise à jour | — |

Dans le JSX, écrivez le signal lui-même (`{qte}`) ou une fonction (`{() => qte.value * 2}`)
pour que l'affichage suive. Écrire `{qte.value}` affiche la valeur **une seule fois**.

## Listes : `<For>`

```tsx
import { signal, For } from "@toufatech/lux";

const taches = signal([{ id: 1, titre: "Livrer" }, { id: 2, titre: "Facturer" }]);

<ul>
  <For each={taches} key={(t) => t.id} fallback={<li>Aucune tâche</li>}>
    {(t) => <li>{t.titre}</li>}
  </For>
</ul>
```

Quand la liste change, seuls les éléments ajoutés, retirés ou déplacés sont touchés.
Un champ où le visiteur est en train d'écrire **garde son texte et le curseur**.
`key` doit être unique et stable (un identifiant), comme `:key` dans Vue.

## Conditions : `<Show>`

```tsx
<Show when={() => panier.value.length > 0} fallback={<p>Panier vide</p>}>
  <a href="/commande">Commander</a>
</Show>
```

## Champs de formulaire : `model`

`model` relie un champ à un signal dans les deux sens (comme `v-model`) :

```tsx
const nom = signal("");
const accepte = signal(false);
const taille = signal("M");

<input model={nom} placeholder="Votre nom" />
<p>Bonjour {nom} !</p>
<label><input type="checkbox" model={accepte} /> J'accepte les conditions</label>
<select model={taille}><option>S</option><option>M</option><option>L</option></select>
```

Marche avec `<input>` (texte, nombre, case à cocher, bouton radio), `<textarea>` et `<select>`.
Pour `type="number"`, la valeur reçue est un nombre.

## Événements et attributs

```tsx
<button onClick={() => ouvert.value = !ouvert.value}>Menu</button>
<div class={() => (ouvert.value ? "menu ouvert" : "menu")} />
<input onInput={(e) => recherche.value = e.currentTarget.value} />
<div ref={(el) => el.scrollIntoView()} />
```

Un attribut écrit avec une fonction ou un signal suit les changements.

## Quand charger le JavaScript : `lux-load`

```tsx
<Compteur lux-load="visible" />                {/* défaut : quand il arrive à l'écran */}
<Chat lux-load="idle" />                       {/* quand le navigateur n'a plus rien à faire */}
<Panier lux-load="eager" />                    {/* tout de suite */}
<Menu lux-load="media:(max-width: 768px)" />   {/* seulement sur téléphone */}
<Carte lux-load="none" />                      {/* jamais : HTML seul */}
```

## Passer des données à un îlot

Les props d'un îlot sont copiées dans la page (en JSON) pour que le navigateur les retrouve :
n'y mettez **jamais** de mot de passe ou de clé. LUX vous prévient si une prop s'appelle
`password`, `token`, `secret`…

## Règles à connaître

- Un composant `"use client"` ne peut pas être `async` : pour charger des données, utilisez
  `fetch` vers une [route API](routes-api.md), ou passez-les en props depuis la page.
- `innerHTML` est interdit dans un îlot (risque de piratage) : écrivez du JSX.
- Seules les variables d'environnement `LUX_PUBLIC_…` sont lisibles dans un îlot.
- Les bibliothèques React (hooks, composants) ne fonctionnent pas : LUX utilise des signaux.
