// Protection XSS des URL : bloque javascript:, vbscript: et data:text/html
// dans href, src, action… Les navigateurs ignorent les espaces et caractères
// de contrôle dans le protocole (« java\tscript: »), on les retire donc avant de tester.

const DANGEROUS = /^(javascript|vbscript):|^data:text\/html/;

export function safeUrl(value: string): string {
  const normalized = value.replace(/[\u0000- ]/g, "").toLowerCase();
  return DANGEROUS.test(normalized) ? "about:blank#bloque-par-lux" : value;
}
