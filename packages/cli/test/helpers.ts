import type { Io } from "../src/main.js";

/**
 * Faux secret assemblé en deux morceaux (préfixe, puis corps de `length` caractères qui cycle
 * sur `alphabet`) : aucune valeur complète ne vit dans le dépôt (design doc §3.4).
 */
export function fake(prefix: string, length: number, alphabet: string): string {
  let body = "";
  while (body.length < length) {
    body += alphabet;
  }
  return prefix + body.slice(0, length);
}

/** Io de test : accumule les sorties au lieu de les écrire. */
export function capture(): Io & { out: string; err: string } {
  const io = {
    out: "",
    err: "",
    stdout(text: string) {
      io.out += text;
    },
    stderr(text: string) {
      io.err += text;
    },
  };
  return io;
}
