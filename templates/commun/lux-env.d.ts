// Déclarations pour l'éditeur : permet d'importer des fichiers CSS dans le code.
declare module "*.css";
// Fichiers Corail (.corail) : LUX écrit à côté de chacun un .corail.d.ts avec ses composants.
declare module "*.corail" {
  const classes: Record<string, string>;
  export default classes;
}
