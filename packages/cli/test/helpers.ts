import type { Io } from "../src/main.js";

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
