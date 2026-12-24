import { parseArgs } from "node:util";
import {
  DEFAULT_MAX_LINES,
  type Finding,
  lint,
  type Severity,
} from "@oumardiagne/claudoscope-core";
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
  --max-lines <n>       Nombre maximal de lignes par fichier (défaut : ${DEFAULT_MAX_LINES})
  --format <text|json>  Format de sortie (défaut : text)
  --fail-on <error|warn>
                        Gravité à partir de laquelle le code de retour vaut 1 (défaut : error)
  --help                Affiche cette aide
  --version             Affiche la version

Codes de retour : 0 si aucun constat n'atteint le seuil de --fail-on,
1 si au moins un constat l'atteint, 2 pour une erreur d'usage ou une erreur interne.
`;

/** Rang de chaque gravité : un constat atteint le seuil s'il vaut au moins son rang. */
const SEVERITY_RANK: Record<Severity, number> = { warn: 0, error: 1 };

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

/**
 * Traduit une erreur de `parseArgs` (en anglais) en message français, à partir de son code
 * et du nom d'option que Node y cite.
 */
function describeArgsError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: unknown } | null)?.code;
  const option = /'(--?[\w-]+)/.exec(message)?.[1] ?? "?";
  if (code === "ERR_PARSE_ARGS_UNKNOWN_OPTION") {
    return `option inconnue : ${option}`;
  }
  if (code === "ERR_PARSE_ARGS_INVALID_OPTION_VALUE") {
    // Valeur absente, ou suivie d'un argument en `-` que Node juge ambigu : il manque une valeur.
    return message.includes("does not take an argument")
      ? `l'option ${option} n'accepte pas de valeur`
      : `l'option ${option} attend une valeur`;
  }
  return `arguments invalides : ${message}`;
}

/** Entier strictement positif écrit en chiffres, ou `undefined`. */
function parseMaxLines(raw: string): number | undefined {
  if (!/^[1-9]\d*$/.test(raw)) {
    return undefined;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : undefined;
}

/** Vrai si au moins un constat atteint le seuil `--fail-on` (invariant 8). */
function reachesThreshold(findings: readonly Finding[], failOn: Severity): boolean {
  return findings.some((finding) => SEVERITY_RANK[finding.severity] >= SEVERITY_RANK[failOn]);
}

function execute(argv: readonly string[], io: Io): number {
  let values: {
    help?: boolean | undefined;
    version?: boolean | undefined;
    format?: string | undefined;
    "max-lines"?: string | undefined;
    "fail-on"?: string | undefined;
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
        "max-lines": { type: "string" },
        "fail-on": { type: "string" },
      },
    }));
  } catch (error) {
    io.stderr(`claudoscope : ${describeArgsError(error)}\n`);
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

  const failOn = values["fail-on"] ?? "error";
  if (failOn !== "error" && failOn !== "warn") {
    io.stderr(`claudoscope : --fail-on inconnu « ${failOn} » (attendu : error ou warn)\n`);
    return EXIT_USAGE;
  }

  let maxLines: number | undefined;
  if (values["max-lines"] !== undefined) {
    maxLines = parseMaxLines(values["max-lines"]);
    if (maxLines === undefined) {
      io.stderr(
        `claudoscope : --max-lines attend un entier strictement positif (reçu : « ${values["max-lines"]} »)\n`,
      );
      return EXIT_USAGE;
    }
  }

  if (positionals.length > 1) {
    io.stderr("claudoscope : un seul chemin est accepté\n");
    return EXIT_USAGE;
  }

  let findings: Finding[];
  try {
    findings = lint({ ...loadRepo(positionals[0] ?? "."), maxLines });
  } catch (error) {
    if (error instanceof RepoError) {
      io.stderr(`claudoscope : ${error.message}\n`);
      return EXIT_USAGE;
    }
    throw error;
  }

  io.stdout(format === "json" ? renderJson(findings) : renderText(findings));
  return reachesThreshold(findings, failOn) ? EXIT_FINDINGS : EXIT_OK;
}
