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
 * Décode chaque `%xx` valide, même si d'autres ne le sont pas (`#100%`). Un octet qui ne forme
 * aucun caractère devient `\uFFFD` : laissé tel quel, il collerait une lettre ou un chiffre au
 * secret qui le suit, et le masquage ne reconnaîtrait plus ce secret.
 */
function decodeEveryPercent(text: string): string {
  return text.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    const decoded = decodePercent(run);
    return decoded === run
      ? run.replace(/%../g, (byte) => decodePercent(byte).replace(/^%..$/, "\uFFFD"))
      : decoded;
  });
}

/**
 * Chemin à citer dans le message : tel qu'écrit, sauf si des `%xx` y cachent un secret. On cite
 * alors la forme décodée, la seule que le masquage sait reconnaître.
 */
function quoted(path: string): string {
  const masked = maskSecrets(path);
  const decoded = decodeEveryPercent(masked);
  return maskSecrets(decoded) === decoded ? masked : maskSecrets(decoded);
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
        message: `Lien mort : « ${quoted(link.url)} » ne mène à aucun fichier (${quoted(resolved)}).`,
      });
    }
    return findings;
  },
};
