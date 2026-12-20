/**
 * Préparation du texte source : normalisation et conversion décalage → ligne/colonne.
 * Opérations pures sur des chaînes, sans entrée-sortie.
 */

/** Position dans un fichier ; ligne et colonne commencent à 1, la colonne compte des unités UTF-16. */
export interface Position {
  readonly line: number;
  readonly column: number;
}

/**
 * Normalise le contenu brut d'un fichier : retire le BOM UTF-8 et ramène les fins de ligne
 * (CRLF, et CR isolé que Markdown traite aussi comme une fin de ligne) à LF, pour que les
 * positions soient identiques quel que soit l'OS qui a écrit le fichier.
 */
export function normalize(content: string): string {
  const withoutBom = content.startsWith("\uFEFF") ? content.slice(1) : content;
  return withoutBom.replace(/\r\n?/g, "\n");
}

/** Position du décalage `offset` dans `source`, qui doit déjà être normalisé (LF seul). */
export function positionAt(source: string, offset: number): Position {
  let line = 1;
  let lineStart = 0;
  for (let index = source.indexOf("\n"); index !== -1 && index < offset; ) {
    line += 1;
    lineStart = index + 1;
    index = source.indexOf("\n", lineStart);
  }
  return { line, column: offset - lineStart + 1 };
}
