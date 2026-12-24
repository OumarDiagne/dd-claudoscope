import { resolveInRepo } from "../paths.js";
import { positionAt } from "../source.js";
import type { Finding, Rule } from "../types.js";
import { quotePath } from "./quote.js";
import { findSecrets } from "./secret-patterns.js";

/**
 * Un `@` ouvre un import en début de texte ou après une espace, ce qui écarte les adresses
 * e-mail. Le chemin court jusqu'à la prochaine espace ; `\ ` y échappe une espace.
 */
const IMPORT = /(?<=^|\s)@((?:[^\s\\]|\\ )*)/g;

/** Suite d'un chemin qui atteint la fin de sa zone. */
const PATH_REST = /^(?:[^\s\\]|\\ )*/;

/** Chemin désigné par un import : sans son ancre `#…`, espaces échappées rétablies. */
function toSpec(raw: string): string {
  const anchor = raw.indexOf("#");
  return (anchor === -1 ? raw : raw.slice(0, anchor)).replaceAll("\\ ", " ");
}

export const deadImport: Rule = {
  id: "dead-import",
  severity: "error",
  docs: "Un import `@chemin` doit mener à un fichier qui existe dans le dépôt.",
  check(ctx) {
    const findings: Finding[] = [];
    const secrets = findSecrets(ctx.source);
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
        const resolved = resolveInRepo(ctx.path, toSpec(raw));
        if (resolved === undefined || ctx.exists(resolved)) {
          continue;
        }
        // Une emphase peut finir au milieu d'un secret : le début cité serait trop court pour être
        // reconnu par le masquage, donc on le remplace d'après la position du secret entier.
        const cut = secrets.find((secret) => secret.start < readUntil && readUntil < secret.end);
        const spec = toSpec(cut ? raw.slice(0, cut.start - start - 1) + cut.masked : raw);
        const shown = cut ? (resolveInRepo(ctx.path, spec) ?? "") : resolved;
        const { line, column } = positionAt(ctx.source, start);
        findings.push({
          ruleId: deadImport.id,
          severity: deadImport.severity,
          path: ctx.path,
          line,
          column,
          message: `Import mort : « @${quotePath(spec)} » ne mène à aucun fichier (${quotePath(shown)}).`,
        });
      }
    }
    return findings;
  },
};
