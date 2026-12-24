import { parse } from "./parse.js";
import { RULES } from "./rules/index.js";
import { maskSecrets } from "./rules/secret-patterns.js";
import { normalize } from "./source.js";
import type { Finding, LintInput } from "./types.js";

/** Seuil de `max-lines` quand l'appelant n'en donne pas. */
export const DEFAULT_MAX_LINES = 200;

/** Comparaison par unités de code : jamais `localeCompare`, qui dépend de la locale et d'ICU. */
function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Ordre du contrat : chemin, ligne, colonne, puis règle. */
function compareFindings(a: Finding, b: Finding): number {
  return (
    compareStrings(a.path, b.path) ||
    a.line - b.line ||
    a.column - b.column ||
    compareStrings(a.ruleId, b.ruleId)
  );
}

/** Analyse les fichiers fournis et renvoie les constats triés, secrets masqués (invariant 6). */
export function lint(input: LintInput): Finding[] {
  const findings: Finding[] = [];
  const maxLines = input.maxLines ?? DEFAULT_MAX_LINES;
  for (const file of input.files) {
    const source = normalize(file.content);
    const { zones, links } = parse(source);
    const ctx = {
      path: file.path,
      source,
      zones,
      links,
      exists: input.exists,
      maxLines,
    };
    for (const rule of RULES) {
      for (const finding of rule.check(ctx)) {
        findings.push(finding);
      }
    }
  }
  // Le tri précède le masquage : deux dossiers au même chemin masqué restent dans un ordre fixe.
  return findings.sort(compareFindings).map((finding) => ({
    ...finding,
    path: maskSecrets(finding.path),
    message: maskSecrets(finding.message),
  }));
}
