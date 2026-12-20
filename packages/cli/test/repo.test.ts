import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { discoverFiles, loadRepo, RepoError } from "../src/repo.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claudoscope-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Écrit `files` (chemins avec des `/`) dans le dépôt temporaire. */
function write(files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

describe("discoverFiles", () => {
  it("trouve les CLAUDE.md de la racine, de .claude et des sous-dossiers, triés", () => {
    write({
      "CLAUDE.md": "",
      ".claude/CLAUDE.md": "",
      "packages/core/CLAUDE.md": "",
      "README.md": "",
      "docs/notes.md": "",
    });
    expect(discoverFiles(root)).toEqual([
      ".claude/CLAUDE.md",
      "CLAUDE.md",
      "packages/core/CLAUDE.md",
    ]);
  });

  it("ignore .git et node_modules, à toute profondeur", () => {
    write({
      "CLAUDE.md": "",
      ".git/CLAUDE.md": "",
      "node_modules/dep/CLAUDE.md": "",
      "packages/a/node_modules/dep/CLAUDE.md": "",
    });
    expect(discoverFiles(root)).toEqual(["CLAUDE.md"]);
  });

  it("exige la casse exacte du nom", () => {
    write({ "claude.md": "", "sub/Claude.md": "" });
    expect(discoverFiles(root)).toEqual([]);
  });

  it("ne suit pas les liens symboliques", (context) => {
    write({ "reel/CLAUDE.md": "" });
    try {
      symlinkSync(join(root, "reel"), join(root, "lien"), "junction");
    } catch {
      context.skip();
    }
    expect(discoverFiles(root)).toEqual(["reel/CLAUDE.md"]);
  });

  it("renvoie RepoError pour un dossier illisible", () => {
    expect(() => discoverFiles(join(root, "absent"))).toThrow(RepoError);
  });
});

describe("loadRepo", () => {
  it("lit le contenu brut, BOM et CRLF compris", () => {
    write({ "CLAUDE.md": "\uFEFFa\r\nb\r\n" });
    expect(loadRepo(root).files).toEqual([{ path: "CLAUDE.md", content: "\uFEFFa\r\nb\r\n" }]);
  });

  it("renvoie RepoError pour un chemin absent ou qui n'est pas un dossier", () => {
    write({ "fichier.txt": "" });
    expect(() => loadRepo(join(root, "absent"))).toThrow(RepoError);
    expect(() => loadRepo(join(root, "fichier.txt"))).toThrow(RepoError);
  });

  it("ne crée ni ne modifie aucun fichier", () => {
    write({ "CLAUDE.md": "@docs/a.md\n" });
    const before = discoverFiles(root);
    const repo = loadRepo(root);
    repo.exists("docs/a.md");
    expect(discoverFiles(root)).toEqual(before);
  });
});

describe("exists", () => {
  it("vrai pour un fichier présent, y compris dans un sous-dossier", () => {
    write({ "docs/a.md": "", "b.md": "" });
    const { exists } = loadRepo(root);
    expect(exists("docs/a.md")).toBe(true);
    expect(exists("b.md")).toBe(true);
  });

  it("faux pour un fichier absent", () => {
    write({ "docs/a.md": "" });
    const { exists } = loadRepo(root);
    expect(exists("docs/absent.md")).toBe(false);
    expect(exists("autre/a.md")).toBe(false);
  });

  it("respecte la casse sur tous les OS, même sous Windows", () => {
    write({ "docs/a.md": "" });
    const { exists } = loadRepo(root);
    expect(exists("Docs/a.md")).toBe(false);
    expect(exists("docs/A.md")).toBe(false);
    expect(exists("docs/a.md")).toBe(true);
  });

  it("faux pour un dossier : un import doit mener à un fichier", () => {
    write({ "docs/a.md": "" });
    expect(loadRepo(root).exists("docs")).toBe(false);
  });

  it("faux quand un segment intermédiaire est un fichier", () => {
    write({ "a.md": "" });
    expect(loadRepo(root).exists("a.md/b.md")).toBe(false);
  });
});
