import { resolveInRepo } from "../paths.js";
import { positionAt } from "../source.js";
import type { Finding, Rule } from "../types.js";

/**
 * Un `@` ouvre un import en début de texte ou après une espace, ce qui écarte les adresses
 * e-mail. Le chemin court jusqu'à la prochaine espace ; `\ ` y échappe une espace.
 */
const IMPORT = /(?<=^|\s)@((?:[^\s\\]|\\ )*)/g;

/** Suite d'un chemin qui atteint la fin de sa zone. */
const PATH_REST = /^(?:[^\s\\]|\\ )*/;

export const deadImport: Rule = {
  id: "dead-import",
  severity: "error",
  docs: "Un import `@chemin` doit mener à un fichier qui existe dans le dépôt.",
  check(ctx) {
    const findings: Finding[] = [];
    // Fin du dernier chemin lu : les zones qu'il traverse ne sont pas relues.
    let readUntil = 0;
    for (const zone of ctx.zones) {
      const text = ctx.source.slice(zone.start, zone.end);
      for (const match of text.matchAll(IMPORT)) {
        const start = zone.start + match.index;
        if (start < readUntil) {
          continue;
        }
        let raw = match[1] ?? "";
        // Seul un chemin qui touche la fin de la zone peut se poursuivre au-delà.
        if (start + 1 + raw.length === zone.end) {
          raw += PATH_REST.exec(ctx.source.slice(zone.end, zone.pathEnd))?.[0] ?? "";
        }
        readUntil = start + 1 + raw.length;
        // Ni un `@` seul ni un chemin entre guillemets ne sont des imports.
        if (raw === "" || raw.startsWith('"') || raw.startsWith("'")) {
          continue;
        }
        const anchor = raw.indexOf("#");
        const spec = (anchor === -1 ? raw : raw.slice(0, anchor)).replaceAll("\\ ", " ");
        const resolved = resolveInRepo(ctx.path, spec);
        if (resolved === undefined || ctx.exists(resolved)) {
          continue;
        }
        const { line, column } = positionAt(ctx.source, start);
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
