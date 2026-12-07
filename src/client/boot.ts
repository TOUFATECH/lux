// Script de démarrage chargé par les pages qui contiennent des îlots.
// Il cherche chaque <lux-island>, charge le JS du composant au bon moment
// (selon lux-load) et le remplace par sa version interactive.

import { createVNode } from "../core/shared.js";
import { toDom } from "./dom.js";

async function mount(el: HTMLElement) {
  if (el.dataset.mounted) return;
  el.dataset.mounted = "1";
  const src = el.dataset.src!;
  // Seuls les fichiers produits par le build LUX sont acceptés.
  if (!/^\/_lux\/islands\/[A-Za-z0-9_-]+\.js$/.test(src)) return;
  const mod = await import(src);
  const props = JSON.parse(el.dataset.props || "{}");
  el.replaceChildren(toDom(createVNode(mod.default, props)));
}

function start() {
  // display:contents n'a pas de boîte : on observe le premier enfant de l'îlot.
  const owner = new Map<Element, HTMLElement>();
  const io =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              if (!e.isIntersecting) continue;
              io!.unobserve(e.target);
              const el = owner.get(e.target);
              if (el) mount(el);
            }
          },
          { rootMargin: "200px" },
        )
      : null;

  document.querySelectorAll<HTMLElement>("lux-island").forEach((el) => {
    const load = el.dataset.load ?? "visible";
    if (load === "eager") return void mount(el);
    if (load === "idle") {
      const idle = (window as any).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
      return void idle(() => mount(el));
    }
    if (load.startsWith("media:")) {
      const mq = matchMedia(load.slice(6));
      if (mq.matches) return void mount(el);
      const onChange = () => mq.matches && (mq.removeEventListener("change", onChange), mount(el));
      return void mq.addEventListener("change", onChange);
    }
    // "visible" (par défaut)
    const target = el.firstElementChild;
    if (io && target) {
      owner.set(target, el);
      io.observe(target);
    } else mount(el);
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
