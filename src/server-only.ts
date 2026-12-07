// import "@toufatech/lux/server-only" en tête d'un fichier = ce fichier ne doit
// JAMAIS partir dans le navigateur. Le build échoue s'il est importé par un
// composant "use client". (Les fichiers *.server.ts sont protégés pareil.)
export {};
