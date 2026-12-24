import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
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

describe("exists : liens symboliques", () => {
  let outside: string;

  beforeEach(() => {
    outside = mkdtempSync(join(tmpdir(), "claudoscope-dehors-"));
  });

  afterEach(() => {
    rmSync(outside, { recursive: true, force: true });
  });

  /** Lien vers un dossier ; `junction` ne demande aucun droit particulier sous Windows. */
  const link = (target: string, path: string) => symlinkSync(target, join(root, path), "junction");

  it("ne vérifie jamais une cible hors du dépôt, présente ou non (invariant 10)", () => {
    writeFileSync(join(outside, "present.md"), "");
    link(outside, "lien");
    const { exists } = loadRepo(root);
    expect(exists("lien/present.md")).toBe(true);
    expect(exists("lien/absent.md")).toBe(true);
  });

  it("suit un lien qui reste dans le dépôt, casse comprise", () => {
    write({ "reel/a.md": "" });
    link(join(root, "reel"), "lien");
    link(join(root, "lien"), "chaine");
    const { exists } = loadRepo(root);
    expect(exists("lien/a.md")).toBe(true);
    expect(exists("chaine/a.md")).toBe(true);
    expect(exists("lien/A.md")).toBe(false);
    expect(exists("lien/absent.md")).toBe(false);
    expect(exists("lien")).toBe(false);
  });

  it("faux pour une boucle de liens", () => {
    link(join(root, "b"), "a");
    link(join(root, "a"), "b");
    expect(loadRepo(root).exists("a/x.md")).toBe(false);
  });

  /** Lien relatif vers un fichier ou un dossier ; Windows peut le refuser sans droit particulier. */
  function relativeLink(target: string, path: string, skip: () => void): void {
    try {
      symlinkSync(target, join(root, path));
    } catch {
      skip();
    }
  }

  it("un `..` remonte depuis la cible réelle du lien qui le précède", (context) => {
    write({ "other/x.md": "", "other/dir/k.md": "", "y.md": "" });
    link(join(root, "other", "dir"), "lien");
    relativeLink("lien/../x.md", "l.md", () => context.skip());
    relativeLink("lien/../y.md", "m.md", () => context.skip());
    const { exists } = loadRepo(root);
    expect(exists("l.md")).toBe(true);
    expect(exists("m.md")).toBe(false);
  });

  it("donne la même réponse quand le dépôt est ouvert par un lien", (context) => {
    write({ "docs/a.md": "" });
    relativeLink(`../${basename(root)}/docs`, "lien", () => context.skip());
    link(join(root, "docs"), "absolu");
    mkdirSync(join(outside, "x", "y"), { recursive: true });
    const alias = join(outside, "x", "y", "depot");
    symlinkSync(root, alias, "junction");
    for (const opened of [root, alias]) {
      const { exists } = loadRepo(opened);
      expect(exists("lien/a.md")).toBe(true);
      expect(exists("lien/absent.md")).toBe(false);
      expect(exists("absolu/a.md")).toBe(true);
      expect(exists("absolu/absent.md")).toBe(false);
    }
  });
});
