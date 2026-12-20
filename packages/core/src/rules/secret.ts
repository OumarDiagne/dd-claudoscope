import { positionAt } from "../source.js";
import type { Finding, Rule } from "../types.js";
import { SECRET_PATTERNS } from "./secret-patterns.js";

/**
 * Lit tout le fichier, code et commentaires HTML compris : un secret commité reste exposé où
 * qu'il soit. Le constat ne contient que le nom du motif et le préfixe suivi de `****`
 * (invariant 6) : la valeur n'est jamais recopiée.
 */
export const secret: Rule = {
  id: "secret",
  severity: "error",
  docs: "Un fichier CLAUDE.md ne doit contenir aucune clé ni aucun jeton connu (valeur masquée dans le constat).",
  check(ctx) {
    const findings: Finding[] = [];
    for (const pattern of SECRET_PATTERNS) {
      for (const match of ctx.source.matchAll(pattern.regex)) {
        const { line, column } = positionAt(ctx.source, match.index);
        const shown = pattern.display?.(match) ?? `${match[1] ?? ""}****`;
        findings.push({
          ruleId: secret.id,
          severity: secret.severity,
          path: ctx.path,
          line,
          column,
          message: `Secret détecté : ${pattern.name} (${shown}).`,
        });
      }
    }
    return findings;
  },
};
