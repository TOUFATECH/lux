// Page écrite en JavaScript pur (.jsx) : LUX accepte JS et TypeScript dans le même projet.
// Le JSX marche aussi dans les fichiers .js.
import Horloge from "../../../components/Horloge.js";

export const metadata = { title: "JavaScript", description: "Une page LUX sans TypeScript." };

export default async function PageJs() {
  const langages = ["JavaScript", "TypeScript"];
  return (
    <>
      <h1>LUX en JavaScript</h1>
      <p>Cette page est en .jsx, l'horloge en .js. Tu choisis : {langages.join(" ou ")}.</p>
      <Horloge lux-load="visible" />
    </>
  );
}
