import { resolveInRepo } from "../paths.js";
import { positionAt } from "../source.js";
import type { Finding, Rule } from "../types.js";
import { maskSecrets } from "./secret-patterns.js";

/** Cible qui commence par un schéma (`https:`, `mailto:`…) : un lien externe, jamais vérifié. */
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;

/** Décode les `%xx` ; une séquence invalide laisse la cible telle quelle. */
function decodePercent(target: string): string {
  try {
    return decodeURIComponent(target);
  } catch {
    return target;
  }
}

/**
 * Cible à citer dans le message : telle qu'écrite, sauf si des `%xx` y cachent un secret. On cite
 * alors la forme décodée, la seule que le masquage de `lint()` sait reconnaître.
 */
function quotedTarget(url: string): string {
  const decoded = decodePercent(url);
  return maskSecrets(decoded) === decoded ? url : decoded;
}

/**
 * Seuls les liens locaux vers un `.md` sont vérifiés : ni URL externe, ni ancre seule,
 * ni autre type de fichier. L'ancre `#…` est retirée et n'est pas vérifiée.
 */
export const deadLink: Rule = {
  id: "dead-link",
  severity: "warn",
  docs: "Un lien Markdown vers un fichier .md doit mener à un fichier qui existe dans le dépôt.",
  check(ctx) {
    const findings: Finding[] = [];
    for (const link of ctx.links) {
      if (SCHEME.test(link.url)) {
        continue;
      }
      const anchor = link.url.indexOf("#");
      const target = decodePercent(anchor === -1 ? link.url : link.url.slice(0, anchor));
      if (!/\.md$/i.test(target)) {
        continue;
      }
      const resolved = resolveInRepo(ctx.path, target);
      if (resolved === undefined || ctx.exists(resolved)) {
        continue;
      }
      const { line, column } = positionAt(ctx.source, link.start);
      findings.push({
        ruleId: deadLink.id,
        severity: deadLink.severity,
        path: ctx.path,
        line,
        column,
        message: `Lien mort : « ${quotedTarget(link.url)} » ne mène à aucun fichier (${resolved}).`,
      });
    }
    return findings;
  },
};
