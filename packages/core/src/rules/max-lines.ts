import type { Rule } from "../types.js";

/** Nombre de lignes de `source` (normalisé) ; un saut de ligne final ne compte pas comme une ligne. */
function countLines(source: string): number {
  if (source === "") {
    return 0;
  }
  const lines = source.split("\n").length;
  return source.endsWith("\n") ? lines - 1 : lines;
}

/** Lit tout le fichier, code et commentaires compris : la longueur pèse sur le contexte entier. */
export const maxLines: Rule = {
  id: "max-lines",
  severity: "warn",
  docs: "Un fichier CLAUDE.md ne doit pas dépasser le nombre maximal de lignes (200 par défaut).",
  check(ctx) {
    const total = countLines(ctx.source);
    if (total <= ctx.maxLines) {
      return [];
    }
    return [
      {
        ruleId: maxLines.id,
        severity: maxLines.severity,
        path: ctx.path,
        line: ctx.maxLines + 1,
        column: 1,
        message: `Fichier trop long : ${total} lignes (maximum ${ctx.maxLines}).`,
      },
    ];
  },
};
