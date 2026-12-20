/**
 * Contrat public de `claudoscope-core`.
 *
 * Invariant : ce paquet n'importe aucun module `node:*` et ne fait aucune
 * entrée-sortie. Le CLI lit le disque et lui passe les fichiers et `exists`.
 */

export { DEFAULT_MAX_LINES, lint } from "./lint.js";
export { isTargetFile } from "./target.js";
export type {
  Finding,
  LintInput,
  Rule,
  RuleContext,
  Severity,
  SourceFile,
} from "./types.js";
