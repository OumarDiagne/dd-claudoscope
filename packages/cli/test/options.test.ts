/**
 * Options `--max-lines` et `--fail-on` : seuil de longueur, seuil de gravité du code de retour,
 * et messages d'erreur d'arguments en français. Dépôts écrits dans un dossier temporaire.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EXIT_FINDINGS, EXIT_OK, EXIT_USAGE, run } from "../src/main.js";
import { capture } from "./helpers.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claudoscope-options-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function write(files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

/** Contenu de `count` lignes sans import, terminé par un saut de ligne. */
function lines(count: number): string {
  return `${Array.from({ length: count }, (_, index) => `ligne ${index + 1}`).join("\n")}\n`;
}

function exec(...args: string[]) {
  const io = capture();
  const code = run([root, ...args], io);
  return { code, out: io.out, err: io.err };
}

describe("max-lines : gate 2 du design doc", () => {
  it("200 lignes : aucun constat, même en mode strict", () => {
    write({ "CLAUDE.md": lines(200) });
    expect(exec()).toMatchObject({ code: EXIT_OK, out: "0 erreur(s), 0 avertissement(s)\n" });
    expect(exec("--fail-on", "warn").code).toBe(EXIT_OK);
  });

  it("201 lignes : un avertissement et le code 0 par défaut", () => {
    write({ "CLAUDE.md": lines(201) });
    const result = exec();
    expect(result.code).toBe(EXIT_OK);
    expect(result.out).toBe(
      "CLAUDE.md:201:1  warn  max-lines  Fichier trop long : 201 lignes (maximum 200).\n\n" +
        "0 erreur(s), 1 avertissement(s)\n",
    );
  });

  it("201 lignes : le code 1 avec --fail-on warn", () => {
    write({ "CLAUDE.md": lines(201) });
    expect(exec("--fail-on", "warn").code).toBe(EXIT_FINDINGS);
    expect(exec("--fail-on=warn").code).toBe(EXIT_FINDINGS);
  });

  it("201 lignes : --fail-on error explicite garde le code 0", () => {
    write({ "CLAUDE.md": lines(201) });
    expect(exec("--fail-on", "error").code).toBe(EXIT_OK);
  });

  it("le JSON porte la gravité warn et suit le même code de retour", () => {
    write({ "CLAUDE.md": lines(201) });
    const result = exec("--format", "json", "--fail-on", "warn");
    expect(result.code).toBe(EXIT_FINDINGS);
    expect(JSON.parse(result.out)).toEqual([
      {
        ruleId: "max-lines",
        severity: "warn",
        path: "CLAUDE.md",
        line: 201,
        column: 1,
        message: "Fichier trop long : 201 lignes (maximum 200).",
      },
    ]);
  });
});

describe("--max-lines", () => {
  it("abaisse le seuil", () => {
    write({ "CLAUDE.md": lines(4) });
    expect(exec().out).toBe("0 erreur(s), 0 avertissement(s)\n");
    expect(exec("--max-lines", "3").out).toContain("max-lines");
    expect(exec("--max-lines=3").out).toContain("(maximum 3)");
  });

  it("relève le seuil", () => {
    write({ "CLAUDE.md": lines(201) });
    expect(exec("--max-lines", "500").out).toBe("0 erreur(s), 0 avertissement(s)\n");
  });

  it.each([["0"], ["-5"], ["abc"], ["1.5"], [""], ["1e3"], ["99999999999999999999"]])(
    "refuse la valeur %j avec le code 2",
    (value) => {
      write({ "CLAUDE.md": lines(1) });
      const result = exec(`--max-lines=${value}`);
      expect(result.code).toBe(EXIT_USAGE);
      expect(result.err).toContain("--max-lines");
      expect(result.out).toBe("");
    },
  );
});

describe("--fail-on", () => {
  it("une erreur donne le code 1 par défaut, avertissements ou non", () => {
    write({ "CLAUDE.md": `@absent.md\n${lines(201)}` });
    expect(exec().code).toBe(EXIT_FINDINGS);
    expect(exec("--fail-on", "warn").code).toBe(EXIT_FINDINGS);
  });

  it("un dépôt sans constat donne 0 même en mode strict", () => {
    write({ "CLAUDE.md": lines(3) });
    expect(exec("--fail-on", "warn").code).toBe(EXIT_OK);
  });

  it("refuse une valeur inconnue avec le code 2", () => {
    write({ "CLAUDE.md": lines(1) });
    const result = exec("--fail-on", "fatal");
    expect(result.code).toBe(EXIT_USAGE);
    expect(result.err).toContain("--fail-on");
    expect(result.out).toBe("");
  });
});

describe("messages d'arguments en français", () => {
  it("option inconnue", () => {
    const result = exec("--inconnu");
    expect(result.code).toBe(EXIT_USAGE);
    expect(result.err).toBe("claudoscope : option inconnue : --inconnu\n");
  });

  it("option courte inconnue", () => {
    expect(exec("-x").err).toBe("claudoscope : option inconnue : -x\n");
  });

  it.each([["--format"], ["--max-lines"], ["--fail-on"]])("valeur manquante pour %s", (option) => {
    const result = exec(option);
    expect(result.code).toBe(EXIT_USAGE);
    expect(result.err).toBe(`claudoscope : l'option ${option} attend une valeur\n`);
  });

  it.each([
    ["--format", ["--format", "--fail-on", "warn"]],
    ["--max-lines", ["--max-lines", "-5"]],
    ["--fail-on", ["--fail-on", "-x"]],
  ])("valeur manquante pour %s, suivie d'un argument en `-`", (option, args) => {
    const result = exec(...args);
    expect(result.code).toBe(EXIT_USAGE);
    expect(result.err).toBe(`claudoscope : l'option ${option} attend une valeur\n`);
  });

  it("valeur donnée à une option sans valeur", () => {
    const result = exec("--help=oui");
    expect(result.code).toBe(EXIT_USAGE);
    expect(result.err).toBe("claudoscope : l'option --help n'accepte pas de valeur\n");
  });

  it("aucun message n'est laissé en anglais", () => {
    for (const args of [["--inconnu"], ["--format"], ["--help=oui"], ["-x"]]) {
      expect(exec(...args).err).not.toMatch(/Unknown|missing|does not take/);
    }
  });
});

describe("aide", () => {
  it("documente les cinq options et la valeur par défaut de --max-lines", () => {
    const io = capture();
    expect(run(["--help"], io)).toBe(EXIT_OK);
    for (const option of ["--max-lines", "--format", "--fail-on", "--help", "--version"]) {
      expect(io.out).toContain(option);
    }
    expect(io.out).toContain("défaut : 200");
  });
});
