// Route attrape-tout : /docs/a, /docs/a/b/c…
import { redirect, type PageProps } from "@toufatech/lux";

export function generateMetadata({ params }: PageProps<{ path: string[] }>) {
  return { title: `Docs : ${params.path.join(" / ")}` };
}

export default function Docs({ params }: PageProps<{ path: string[] }>) {
  if (params.path[0] === "ancien") redirect("/docs/nouveau", 308);
  return <h1>Docs : {params.path.join(" / ")}</h1>;
}
