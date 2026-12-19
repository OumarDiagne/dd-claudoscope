import { parseArgs } from "node:util";
import { VERSION } from "./version.js";

/** Sorties du CLI, injectées pour que `run` reste testable sans `process`. */
export interface Io {
  stdout(text: string): void;
  stderr(text: string): void;
}

/** Codes de retour du contrat (design doc §2). */
export const EXIT_OK = 0;
export const EXIT_FINDINGS = 1;
export const EXIT_USAGE = 2;

const HELP = `Usage : claudoscope [chemin] [options]

Options :
  --help       Affiche cette aide
  --version    Affiche la version
`;

/**
 * Point d'entrée testable : analyse les arguments et renvoie le code de retour.
 * Toute exception interne donne le code 2 : sans ce filet, Node sortirait avec
 * le code 1, qui signifie « constats trouvés » (design doc §5, invariant 8).
 */
export function run(argv: readonly string[], io: Io): number {
  try {
    return execute(argv, io);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    try {
      io.stderr(`claudoscope : erreur interne : ${message}\n`);
    } catch {
      // La sortie d'erreur elle-même a échoué : le code de retour reste le seul signal.
    }
    return EXIT_USAGE;
  }
}

function execute(argv: readonly string[], io: Io): number {
  let values: { help?: boolean | undefined; version?: boolean | undefined };
  try {
    ({ values } = parseArgs({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        help: { type: "boolean" },
        version: { type: "boolean" },
      },
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    io.stderr(`claudoscope : ${message}\n`);
    return EXIT_USAGE;
  }

  if (values.help) {
    io.stdout(HELP);
    return EXIT_OK;
  }
  if (values.version) {
    io.stdout(`${VERSION}\n`);
    return EXIT_OK;
  }

  io.stdout("claudoscope : aucune règle n'est encore implémentée.\n");
  return EXIT_OK;
}
