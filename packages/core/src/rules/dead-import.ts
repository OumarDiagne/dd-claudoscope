import { resolveInRepo } from "../paths.js";
import { positionAt } from "../source.js";
import type { Finding, Rule } from "../types.js";

/**
 * Un `@` ouvre un import en début de texte ou après une espace, ce qui écarte les adresses
 * e-mail. Le chemin court jusqu'à la prochaine espace ; `\ ` y échappe une espace.
 */
const IMPORT = /(?<=^|\s)@((?:[^\s\\]|\\ )+)/g;

export const deadImport: Rule = {
  id: "dead-import",
  severity: "error",
  docs: "Un import `@chemin` doit mener à un fichier qui existe dans le dépôt.",
  check(ctx) {
    const findings: Finding[] = [];
    for (const zone of ctx.zones) {
      const text = ctx.source.slice(zone.start, zone.pathEnd);
      for (const match of text.matchAll(IMPORT)) {
        // Au-delà de la zone, on ne fait que terminer un chemin : une autre zone lit la suite.
        if (zone.start + match.index >= zone.end) {
          break;
        }
        const raw = match[1] ?? "";
        // Un chemin entre guillemets n'est pas un import.
        if (raw.startsWith('"') || raw.startsWith("'")) {
          continue;
        }
        const anchor = raw.indexOf("#");
        const spec = (anchor === -1 ? raw : raw.slice(0, anchor)).replaceAll("\\ ", " ");
        const resolved = resolveInRepo(ctx.path, spec);
        if (resolved === undefined || ctx.exists(resolved)) {
          continue;
        }
        const { line, column } = positionAt(ctx.source, zone.start + match.index);
        findings.push({
          ruleId: deadImport.id,
          severity: deadImport.severity,
          path: ctx.path,
          line,
          column,
          message: `Import mort : « @${spec} » ne mène à aucun fichier (${resolved}).`,
        });
      }
    }
    return findings;
  },
};
