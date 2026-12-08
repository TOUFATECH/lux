// Description d'un build (.lux/manifest.json) : le contrat entre le build et le serveur.

import type { RouteEntry } from "../router/router.js";

export interface Manifest {
  buildId: string;
  dev: boolean;
  routes: RouteEntry[];
  notFound?: string;
  rootLayout?: string;
  middleware?: string;
  rootError?: string;
  /** nom de sortie (page ou layout) → feuilles de style à charger */
  css: Record<string, string[]>;
  /** contenu des feuilles de style (pour les inclure dans la page sans lire le disque) */
  cssText: Record<string, string>;
  /** îlot → URL de son JS (avec empreinte) */
  islands: Record<string, string>;
  /** URL du script de démarrage (avec empreinte) */
  boot?: string;
  /** fichier JS client → fichiers qu'il importe (pour tout précharger d'un coup) */
  deps: Record<string, string[]>;
}

/** Dossiers produits par le build, à la racine du projet. */
export const OUT = {
  live: ".lux",
  next: ".lux-next",
  old: ".lux-old",
} as const;
