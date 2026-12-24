/**
 * Citation d'un chemin du fichier analysé dans le message d'un constat, sans jamais divulguer un
 * secret que des `%xx` cacheraient au masquage (invariant 6).
 */
import { maskSecrets } from "./secret-patterns.js";

/** Décode les `%xx` ; une séquence invalide laisse le texte tel quel. */
export function decodePercent(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Décode chaque `%xx` valide, même si d'autres ne le sont pas (`#100%`). Un octet qui ne forme
 * aucun caractère devient `\uFFFD` : laissé tel quel, il collerait une lettre ou un chiffre au
 * secret qui le suit, et le masquage ne reconnaîtrait plus ce secret. Un caractère de contrôle
 * aussi, pour qu'un `%0A` ne coupe pas la ligne du constat.
 */
function decodeEveryPercent(text: string): string {
  return text.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    const decoded = decodePercent(run);
    const readable =
      decoded === run
        ? run.replace(/%../g, (byte) => decodePercent(byte).replace(/^%..$/, "\uFFFD"))
        : decoded;
    return readable.replace(/\p{Cc}/gu, "\uFFFD");
  });
}

/**
 * Chemin à citer dans le message : tel qu'écrit, sauf si des `%xx` y cachent un secret. On cite
 * alors la forme décodée, la seule que le masquage sait reconnaître.
 */
export function quotePath(path: string): string {
  const masked = maskSecrets(path);
  const decoded = decodeEveryPercent(masked);
  const maskedDecoded = maskSecrets(decoded);
  return maskedDecoded === decoded ? masked : maskedDecoded;
}
