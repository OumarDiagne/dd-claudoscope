/**
 * Rendu des constats. Les deux formats sont des contrats protégés par snapshot
 * (invariant 9) : toute modification doit être volontaire.
 */
import type { Finding } from "@oumardiagne/claudoscope-core";

/**
 * Texte brut sans couleur : une ligne par constat (`chemin:ligne:colonne  gravité  règle  message`),
 * puis, après une ligne vide s'il y a des constats, le bilan `N erreur(s), M avertissement(s)`.
 */
export function renderText(findings: readonly Finding[]): string {
  const lines = findings.map(
    (f) => `${f.path}:${f.line}:${f.column}  ${f.severity}  ${f.ruleId}  ${f.message}\n`,
  );
  const errors = findings.filter((f) => f.severity === "error").length;
  const warnings = findings.length - errors;
  const summary = `${errors} erreur(s), ${warnings} avertissement(s)\n`;
  return findings.length === 0 ? summary : `${lines.join("")}\n${summary}`;
}

/** Tableau JSON des constats, clés dans un ordre fixe, indentation de 2 espaces, LF final. */
export function renderJson(findings: readonly Finding[]): string {
  const ordered = findings.map((f) => ({
    ruleId: f.ruleId,
    severity: f.severity,
    path: f.path,
    line: f.line,
    column: f.column,
    message: f.message,
  }));
  return `${JSON.stringify(ordered, null, 2)}\n`;
}
