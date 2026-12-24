/**
 * Parsing Markdown minimal : repère les zones de texte « ordinaire » et les liens d'un fichier.
 * Ni le code (bloc, indenté ou inline) ni le HTML (dont les commentaires, que Claude Code
 * retire avant l'injection) n'en font partie : mdast ne les range pas parmi les textes ni
 * les liens, donc aucune heuristique n'est nécessaire.
 */
import { fromMarkdown } from "mdast-util-from-markdown";

/** Zone de texte, en décalages dans le source brut (`end` exclu). */
export interface TextZone {
  readonly start: number;
  readonly end: number;
  /**
   * Fin de la portion où un chemin commencé dans la zone peut se poursuivre (au moins `end`).
   * Elle dépasse `end` quand Markdown a lu comme une emphase les `_` d'un nom de fichier :
   * `@docs/__tests__/a.md` donne un texte, un gras et un texte, mais un seul chemin.
   */
  readonly pathEnd: number;
}

/**
 * Lien Markdown : `[texte](cible)` ou définition `[id]: cible`. Les images et les usages de
 * références (`[texte][id]`) n'en sont pas : la définition porte déjà la cible.
 */
export interface Link {
  /** Cible telle que mdast la donne (échappements et entités résolus, `%xx` conservés). */
  readonly url: string;
  /** Décalage du début du lien (le `[`) dans le source brut. */
  readonly start: number;
}

/** Ce que les règles lisent d'un fichier. */
export interface ParsedDocument {
  readonly zones: TextZone[];
  readonly links: Link[];
}

/** Forme minimale d'un nœud mdast, la seule dont ce module a besoin. */
interface MdNode {
  readonly type: string;
  readonly url?: string | undefined;
  readonly position?:
    | {
        readonly start: { readonly offset?: number | undefined };
        readonly end: { readonly offset?: number | undefined };
      }
    | undefined;
  readonly children?: readonly MdNode[] | undefined;
}

/**
 * Zones de texte et liens de `source` (déjà normalisé), dans l'ordre du document.
 * Les bornes des zones viennent du source brut : la `value` d'un nœud est déjà transformée
 * (échappements, entités), donc ne sert jamais à lire un chemin d'import.
 */
export function parse(source: string): ParsedDocument {
  const document: ParsedDocument = { zones: [], links: [] };
  collect(fromMarkdown(source), source, document);
  return document;
}

function collect(node: MdNode, source: string, document: ParsedDocument): void {
  const start = node.position?.start.offset;
  if ((node.type === "link" || node.type === "definition") && start !== undefined) {
    document.links.push({ url: node.url ?? "", start });
  }
  const children = node.children ?? [];
  const pathEnds = findPathEnds(children, source);
  children.forEach((child, index) => {
    if (child.type !== "text") {
      collect(child, source, document);
      return;
    }
    const textStart = child.position?.start.offset;
    const textEnd = child.position?.end.offset;
    if (textStart !== undefined && textEnd !== undefined) {
      const pathEnd = pathEnds[index] ?? textEnd;
      document.zones.push({ start: textStart, end: textEnd, pathEnd });
    }
  });
}

/** Vrai pour un voisin qui prolonge un chemin : un texte ou une emphase en `_`. */
function continuesPath(node: MdNode, source: string): boolean {
  if (node.type === "text") {
    return true;
  }
  const start = node.position?.start.offset;
  const isEmphasis = node.type === "emphasis" || node.type === "strong";
  return isEmphasis && start !== undefined && source[start] === "_";
}

/**
 * Pour chaque voisin, fin de la suite de textes et d'emphases en `_` à laquelle il appartient.
 * Les emphases en `*` l'arrêtent, car `@a.md**note**` est un chemin suivi d'un texte en gras ;
 * un `_`, lui, n'ouvre jamais d'emphase juste après une lettre ou un chiffre (CommonMark).
 * Un seul passage, de droite à gauche : le coût reste linéaire sur un long paragraphe.
 */
function findPathEnds(children: readonly MdNode[], source: string): (number | undefined)[] {
  let end: number | undefined;
  return children
    .toReversed()
    .map((node) => {
      end = continuesPath(node, source) ? (end ?? node.position?.end.offset) : undefined;
      return end;
    })
    .reverse();
}
