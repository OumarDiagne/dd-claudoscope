/**
 * Tests de bout en bout de la tranche `dead-import` : de vrais dépôts écrits dans un dossier
 * temporaire, passés à `run`. Les formats texte et JSON sont figés par snapshot (invariant 9).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXIT_FINDINGS, EXIT_OK, EXIT_USAGE, run } from "../src/main.js";
import { capture } from "./helpers.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claudoscope-e2e-"));
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function write(files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

/** Dépôt avec trois imports morts : texte courant, sous-dossier, et casse erronée. */
function writeFautive(): void {
  write({
    "CLAUDE.md": "# Projet\n\nVoir @docs/absent.md pour la suite.\n\n- @docs/a.md\n",
    "docs/a.md": "",
    "sub/CLAUDE.md": "@../absent.md\n",
    ".claude/CLAUDE.md": "@../Docs/a.md\n",
  });
}

function writeSaine(): void {
  write({ "CLAUDE.md": "# Projet\n\nVoir @docs/a.md pour la suite.\n", "docs/a.md": "" });
}

describe("dead-import : fixture fautive", () => {
  it("rend le texte attendu et renvoie 1", () => {
    writeFautive();
    const io = capture();
    expect(run([root], io)).toBe(EXIT_FINDINGS);
    expect(io.err).toBe("");
    expect(io.out).toMatchSnapshot();
  });

  it("rend le JSON attendu et renvoie 1", () => {
    writeFautive();
    const io = capture();
    expect(run([root, "--format", "json"], io)).toBe(EXIT_FINDINGS);
    expect(io.err).toBe("");
    expect(io.out).toMatchSnapshot();
  });

  it("le JSON est un tableau valide, avec des chemins en /", () => {
    writeFautive();
    const io = capture();
    run([root, "--format=json"], io);
    const findings = JSON.parse(io.out) as { path: string }[];
    expect(findings.map((f) => f.path)).toEqual([
      ".claude/CLAUDE.md",
      "CLAUDE.md",
      "sub/CLAUDE.md",
    ]);
  });

  it("donne deux fois exactement la même sortie", () => {
    writeFautive();
    const first = capture();
    const second = capture();
    run([root], first);
    run([root], second);
    expect(second.out).toBe(first.out);
  });
});

describe("dead-import : fixture saine", () => {
  it("renvoie 0 avec un bilan vide en texte", () => {
    writeSaine();
    const io = capture();
    expect(run([root], io)).toBe(EXIT_OK);
    expect(io.out).toBe("0 erreur(s), 0 avertissement(s)\n");
  });

  it("renvoie 0 avec un tableau vide en JSON", () => {
    writeSaine();
    const io = capture();
    expect(run([root, "--format", "json"], io)).toBe(EXIT_OK);
    expect(io.out).toBe("[]\n");
  });

  it("ne signale ni code inline, ni e-mail, ni commentaire HTML", () => {
    write({
      "CLAUDE.md": [
        "Écrire à nom@absent.md ou voir `@absent.md`.",
        "",
        "<!-- @absent.md -->",
        "",
      ].join("\n"),
    });
    const io = capture();
    expect(run([root], io)).toBe(EXIT_OK);
  });

  it("analyse le dossier courant quand aucun chemin n'est donné", () => {
    writeFautive();
    vi.spyOn(process, "cwd").mockReturnValue(root);
    const io = capture();
    expect(run([], io)).toBe(EXIT_FINDINGS);
    expect(io.out).toContain("CLAUDE.md:3:6");
  });
});

describe("codes de retour 2", () => {
  it.each([
    ["option inconnue", ["--inconnu"], "inconnu"],
    ["format inconnu", ["--format", "xml"], "format inconnu"],
    ["format sans valeur", ["--format"], "format"],
    ["deux chemins", ["a", "b"], "un seul chemin"],
  ])("%s", (_cas, argv, message) => {
    const io = capture();
    expect(run(argv, io)).toBe(EXIT_USAGE);
    expect(io.err).toContain(message);
    expect(io.out).toBe("");
  });

  it("chemin absent : message clair, pas d'erreur interne", () => {
    const io = capture();
    expect(run([join(root, "absent")], io)).toBe(EXIT_USAGE);
    expect(io.err).toContain("chemin illisible");
    expect(io.err).not.toContain("interne");
  });

  it("chemin qui est un fichier et non un dossier", () => {
    write({ "fichier.txt": "" });
    const io = capture();
    expect(run([join(root, "fichier.txt")], io)).toBe(EXIT_USAGE);
    expect(io.err).toContain("pas un dossier");
  });
});

describe("aide", () => {
  it("documente --format et les codes de retour", () => {
    const io = capture();
    expect(run(["--help"], io)).toBe(EXIT_OK);
    expect(io.out).toContain("--format");
    expect(io.out).toContain("Codes de retour");
  });
});
