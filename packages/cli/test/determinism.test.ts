/**
 * Gate 4 (déterminisme), vu depuis le CLI : de vrais dépôts écrits dans des dossiers temporaires,
 * puis analysés par `run` et par le binaire compilé. Les mêmes fichiers doivent donner la même
 * sortie, octet pour octet (invariant 3). Le faux secret est assemblé ici (design doc §3.4).
 */
import { execFileSync, spawn as spawnAsync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EXIT_FINDINGS, EXIT_OK, run } from "../src/main.js";
import { capture, fake } from "./helpers.js";

const roots: string[] = [];

beforeEach(() => {
  roots.length = 0;
});

afterEach(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

function newRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "claudoscope-determinism-"));
  roots.push(root);
  return root;
}

function write(root: string, files: [path: string, content: string][]): void {
  for (const [path, content] of files) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

/** Analyse avec `run` : code de retour et sorties, texte ou JSON. */
function analyse(root: string, extra: string[] = []) {
  const io = capture();
  const code = run([root, ...extra], io);
  return { code, out: io.out, err: io.err };
}

const AWS = fake("AKIA", 16, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");

/** Les quatre règles dans un seul fichier : commentaire sur deux lignes, bloc de code, emoji. */
const LINES = [
  "# Projet", // 1
  "", // 2
  "Voir @docs/absent.md ici.", // 3 : dead-import
  "Lien : [guide](docs/absent.md#ancre) ici.", // 4 : dead-link
  "", // 5
  "<!-- commentaire", // 6
  "sur deux lignes -->", // 7
  "", // 8
  "```", // 9
  `Clé : ${AWS}`, // 10 : secret
  "```", // 11 : max-lines (--max-lines 10) signalé à la ligne 11
  "", // 12
  "Fin avec é et 😀 @autre.md", // 13 : dead-import après un caractère hors BMP
];

const MAX_LINES = ["--max-lines", "10"];

function writeRepo(root: string, eol: string, bom = ""): void {
  const text = (lines: string[]) => bom + lines.join(eol) + eol;
  write(root, [
    ["CLAUDE.md", text(LINES)],
    ["sub/CLAUDE.md", text(["@../absent.md"])],
  ]);
}

describe("CRLF, BOM et CR isolé donnent la sortie de la version LF", () => {
  const variants: [string, string, string][] = [
    ["CRLF", "\r\n", ""],
    ["BOM et CRLF", "\r\n", "\uFEFF"],
    ["BOM et LF", "\n", "\uFEFF"],
    ["CR isolé", "\r", ""],
  ];

  it("la version LF signale bien les quatre règles (la comparaison n'est pas vide)", () => {
    const root = newRoot();
    writeRepo(root, "\n");
    const { code, out } = analyse(root, MAX_LINES);
    expect(code).toBe(EXIT_FINDINGS);
    for (const rule of ["dead-import", "dead-link", "secret", "max-lines"]) {
      expect(out).toContain(rule);
    }
  });

  it.each(variants)("%s : même texte et même JSON", (_name, eol, bom) => {
    const reference = newRoot();
    writeRepo(reference, "\n");
    const variant = newRoot();
    writeRepo(variant, eol, bom);

    for (const format of ["text", "json"]) {
      const expected = analyse(reference, [...MAX_LINES, "--format", format]);
      const actual = analyse(variant, [...MAX_LINES, "--format", format]);
      expect(actual).toEqual(expected);
    }
  });
});

describe("l'ordre de création des fichiers ne change pas la sortie", () => {
  const files: [string, string][] = [
    ["b/CLAUDE.md", "@absent-b.md\n"],
    ["a/CLAUDE.md", "@absent-a.md\n"],
    ["CLAUDE.md", "@absent.md\n"],
    [".claude/CLAUDE.md", "@../absent-claude.md\n"],
    ["Z/CLAUDE.md", "@absent-z.md\n"],
  ];

  it("trie par unités de code : `.`, puis majuscules, puis minuscules", () => {
    const first = newRoot();
    write(first, files);
    const second = newRoot();
    write(second, [...files].reverse());

    const expected = analyse(first);
    expect(analyse(second)).toEqual(expected);
    const paths = expected.out
      .split("\n")
      .filter((line) => line.includes("dead-import"))
      .map((line) => line.split(":")[0]);
    expect(paths).toEqual([
      ".claude/CLAUDE.md",
      "CLAUDE.md",
      "Z/CLAUDE.md",
      "a/CLAUDE.md",
      "b/CLAUDE.md",
    ]);
  });
});

describe("casse : `@Docs/a.md` pour un fichier `docs/a.md`", () => {
  it("est signalé, alors que `@docs/a.md` ne l'est pas", () => {
    const fautif = newRoot();
    write(fautif, [
      ["CLAUDE.md", "Voir @Docs/a.md ici.\n"],
      ["docs/a.md", ""],
    ]);
    const result = analyse(fautif);
    expect(result.code).toBe(EXIT_FINDINGS);
    expect(result.out).toContain("CLAUDE.md:1:6  error  dead-import");
    expect(result.out).toContain("« @Docs/a.md »");

    const sain = newRoot();
    write(sain, [
      ["CLAUDE.md", "Voir @docs/a.md ici.\n"],
      ["docs/a.md", ""],
    ]);
    expect(analyse(sain).code).toBe(EXIT_OK);
  });
});

describe("chemins", () => {
  it("n'utilisent jamais la barre oblique inverse, en texte comme en JSON", () => {
    const root = newRoot();
    write(root, [
      ["sub/deep/CLAUDE.md", "@../absent.md\n[lien](../absent.md)\n"],
      [".claude/CLAUDE.md", "@../absent.md\n"],
    ]);
    for (const format of ["text", "json"]) {
      const { out } = analyse(root, ["--format", format]);
      expect(out).toContain("sub/deep/CLAUDE.md");
      expect(out).not.toContain("\\");
    }
    expect(analyse(root).out).toContain("sub/deep/CLAUDE.md:1:1  error  dead-import");
  });
});

describe("binaire compilé", () => {
  const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
  const bin = join(repoRoot, "packages", "cli", "dist", "bin.js");

  beforeAll(() => {
    // `tsc -b` est incrémental : rapide si `dist` est à jour, et il rend le test autonome.
    const tsc = join(repoRoot, "node_modules", "typescript", "bin", "tsc");
    execFileSync(process.execPath, [tsc, "-b"], { cwd: repoRoot });
  }, 120_000);

  function spawn(root: string, extra: string[] = []) {
    return spawnSync(process.execPath, [bin, root, ...extra], { encoding: "utf8" });
  }

  it("donne la même sortie et le même code que `run` sur un dépôt fautif", () => {
    const root = newRoot();
    writeRepo(root, "\r\n");
    const expected = analyse(root, MAX_LINES);
    const real = spawn(root, MAX_LINES);
    expect(real.status).toBe(EXIT_FINDINGS);
    expect(real.stdout).toBe(expected.out);
    expect(real.stderr).toBe("");
    expect(real.stdout).not.toContain("\r");
  });

  it("renvoie 0 et un bilan vide sur un dépôt sain", () => {
    const root = newRoot();
    write(root, [["CLAUDE.md", "# Projet\n"]]);
    const real = spawn(root);
    expect(real.status).toBe(EXIT_OK);
    expect(real.stdout).toBe(analyse(root).out);
  });

  /** Lance le binaire et ferme la lecture dès les premiers octets, comme `| head -1`. */
  function closeEarly(
    root: string,
    extra: string[],
  ): Promise<{ code: number | null; err: string }> {
    return new Promise((resolve, reject) => {
      const child = spawnAsync(process.execPath, [bin, root, ...extra]);
      let err = "";
      child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
        err += chunk;
      });
      child.stdout.once("data", () => child.stdout.destroy());
      child.on("error", reject);
      child.on("close", (code) => resolve({ code, err }));
    });
  }

  it("une sortie fermée avant la fin garde le code de l'analyse (invariant 8)", async () => {
    const root = newRoot();
    // Des avertissements seuls : le code 0 distingue l'analyse d'un plantage de Node (code 1).
    write(root, [["CLAUDE.md", "[x](absent.md)\n".repeat(5000)]]);
    expect(await closeEarly(root, [])).toEqual({ code: EXIT_OK, err: "" });
    expect(await closeEarly(root, ["--fail-on", "warn"])).toEqual({ code: EXIT_FINDINGS, err: "" });
  });
});
