/**
 * Parsing Markdown minimal : repère les zones de texte « ordinaire » d'un fichier.
 * Ni le code (bloc, indenté ou inline) ni le HTML (dont les commentaires, que Claude Code
 * retire avant l'injection) n'en font partie.
 */
import { fromMarkdown } from "mdast-util-from-markdown";

/** Zone de texte, en décalages dans le source brut (`end` exclu). */
export interface TextZone {
  readonly start: number;
  readonly end: number;
}

/** Forme minimale d'un nœud mdast, la seule dont ce module a besoin. */
interface MdNode {
  readonly type: string;
  readonly position?:
    | {
        readonly start: { readonly offset?: number | undefined };
        readonly end: { readonly offset?: number | undefined };
      }
    | undefined;
  readonly children?: readonly MdNode[] | undefined;
}

/**
 * Zones de texte de `source` (déjà normalisé), dans l'ordre du document.
 * Les bornes viennent du source brut : la `value` d'un nœud est déjà transformée
 * (échappements, entités), donc ne sert jamais à lire un chemin.
 */
export function textZones(source: string): TextZone[] {
  const zones: TextZone[] = [];
  collect(fromMarkdown(source), zones);
  return zones;
}

function collect(node: MdNode, zones: TextZone[]): void {
  if (node.type === "text") {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start !== undefined && end !== undefined) {
      zones.push({ start, end });
    }
    return;
  }
  for (const child of node.children ?? []) {
    collect(child, zones);
  }
}
