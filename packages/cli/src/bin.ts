#!/usr/bin/env node
import { EXIT_USAGE, run } from "./main.js";

/**
 * Les erreurs d'écriture arrivent après `run`, hors de son filet : sans écouteur, Node sortirait
 * avec le code 1, réservé aux constats (invariant 8). Un lecteur parti avant la fin (`| head`)
 * n'est pas une erreur, donc le code de l'analyse reste ; Windows peut le signaler par `EOF`.
 */
process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EPIPE" && error.code !== "EOF") {
    process.exitCode = EXIT_USAGE;
  }
});
process.stderr.on("error", () => {
  // Rien à signaler nulle part : le code de retour déjà fixé reste le seul signal.
});

process.exitCode = run(process.argv.slice(2), {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
});
