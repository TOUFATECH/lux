"use client";
import { signal, For, Show } from "@toufatech/lux";
export default function Liste() {
  const items = signal([{ id: 1, nom: "Un" }, { id: 2, nom: "Deux" }]);
  const texte = signal("");
  const accepte = signal(false);
  const choix = signal("b");
  let n = 3;
  return (
    <div>
      <ul id="liste">
        <For each={items} key={(x) => x.id} fallback={<li id="vide">Vide</li>}>
          {(x) => <li data-id={x.id}><input class="champ" />{x.nom}</li>}
        </For>
      </ul>
      <button id="ajout" onClick={() => (items.value = [{ id: n, nom: "N" + n++ }, ...items.value])}>Ajouter</button>
      <button id="inverse" onClick={() => (items.value = [...items.value].reverse())}>Inverser</button>
      <button id="vider" onClick={() => (items.value = [])}>Vider</button>
      <input id="texte" model={texte} />
      <p id="echo">{texte}</p>
      <input id="case" type="checkbox" model={accepte} />
      <Show when={accepte} fallback={<span id="etat">non</span>}><span id="etat">oui</span></Show>
      <select id="sel" model={choix}><option value="a">A</option><option value="b">B</option></select>
      <span id="choix">{choix}</span>
      <button id="raz" onClick={() => (texte.value = "remis")}>RAZ</button>
    </div>
  );
}
