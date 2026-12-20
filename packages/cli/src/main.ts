import { parseArgs } from "node:util";
import { type Finding, lint } from "@oumardiagne/claudoscope-core";
import { renderJson, renderText } from "./render.js";
import { loadRepo, RepoError } from "./repo.js";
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

Analyse les fichiers CLAUDE.md du dépôt indiqué (dossier courant par défaut).

Options :
  --format <text|json>  Format de sortie (défaut : text)
  --help                Affiche cette aide
  --version             Affiche la version

Codes de retour : 0 si aucune erreur, 1 si une erreur est trouvée,
2 pour une erreur d'usage ou une erreur interne.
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
  let values: {
    help?: boolean | undefined;
    version?: boolean | undefined;
    format?: string | undefined;
  };
  let positionals: string[];
  try {
    ({ values, positionals } = parseArgs({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        help: { type: "boolean" },
        version: { type: "boolean" },
        format: { type: "string" },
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

  const format = values.format ?? "text";
  if (format !== "text" && format !== "json") {
    io.stderr(`claudoscope : format inconnu « ${format} » (attendu : text ou json)\n`);
    return EXIT_USAGE;
  }
  if (positionals.length > 1) {
    io.stderr("claudoscope : un seul chemin est accepté\n");
    return EXIT_USAGE;
  }

  let findings: Finding[];
  try {
    findings = lint(loadRepo(positionals[0] ?? "."));
  } catch (error) {
    if (error instanceof RepoError) {
      io.stderr(`claudoscope : ${error.message}\n`);
      return EXIT_USAGE;
    }
    throw error;
  }

  io.stdout(format === "json" ? renderJson(findings) : renderText(findings));
  return findings.some((finding) => finding.severity === "error") ? EXIT_FINDINGS : EXIT_OK;
}
