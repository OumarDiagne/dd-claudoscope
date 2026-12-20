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
  collect(fromMarkdown(source), document);
  return document;
}

function collect(node: MdNode, document: ParsedDocument): void {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (node.type === "text") {
    if (start !== undefined && end !== undefined) {
      document.zones.push({ start, end });
    }
    return;
  }
  if ((node.type === "link" || node.type === "definition") && start !== undefined) {
    document.links.push({ url: node.url ?? "", start });
  }
  for (const child of node.children ?? []) {
    collect(child, document);
  }
}
