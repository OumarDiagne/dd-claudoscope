import { describe, expect, it } from "vitest";
import { dirname, isOutsideRepo, resolveInRepo } from "../src/paths.js";

describe("dirname", () => {
  it.each([
    ["CLAUDE.md", ""],
    [".claude/CLAUDE.md", ".claude"],
    ["packages/core/CLAUDE.md", "packages/core"],
  ])("dossier de %s : %j", (path, expected) => {
    expect(dirname(path)).toBe(expected);
  });
});

describe("isOutsideRepo", () => {
  it.each([
    ["/etc/hosts", "absolu POSIX"],
    ["\\\\serveur\\partage\\a.md", "absolu Windows ou UNC"],
    ["C:/docs/a.md", "lettre de lecteur avec /"],
    ["c:\\docs\\a.md", "lettre de lecteur avec \\"],
    ["~/.claude/notes.md", "dossier personnel"],
  ])("%s est hors dépôt (%s)", (spec) => {
    expect(isOutsideRepo(spec)).toBe(true);
  });

  it.each([["docs/a.md"], ["./docs/a.md"], ["../a.md"], ["~notes.md"], ["docs/c:/a.md"]])(
    "%s est un chemin relatif",
    (spec) => {
      expect(isOutsideRepo(spec)).toBe(false);
    },
  );
});

describe("resolveInRepo", () => {
  it.each([
    ["CLAUDE.md", "docs/a.md", "docs/a.md"],
    ["CLAUDE.md", "./docs/a.md", "docs/a.md"],
    [".claude/CLAUDE.md", "rules.md", ".claude/rules.md"],
    ["packages/core/CLAUDE.md", "../cli/a.md", "packages/cli/a.md"],
    ["packages/core/CLAUDE.md", "../../a.md", "a.md"],
    ["CLAUDE.md", "docs//./a.md", "docs/a.md"],
    ["CLAUDE.md", "docs/sub/../a.md", "docs/a.md"],
    ["CLAUDE.md", "docs/", "docs"],
    ["CLAUDE.md", "Docs/A.md", "Docs/A.md"],
  ])("depuis %s, %s donne %s", (fromFile, spec, expected) => {
    expect(resolveInRepo(fromFile, spec)).toBe(expected);
  });

  it.each([
    ["CLAUDE.md", "../a.md"],
    ["packages/core/CLAUDE.md", "../../../a.md"],
    ["CLAUDE.md", "docs/../../a.md"],
    ["CLAUDE.md", "/etc/hosts"],
    ["CLAUDE.md", "~/notes.md"],
    ["CLAUDE.md", "C:/docs/a.md"],
  ])("depuis %s, %s n'est jamais vérifié", (fromFile, spec) => {
    expect(resolveInRepo(fromFile, spec)).toBeUndefined();
  });

  it.each([[""], ["."], ["./"], ["docs/.."]])("%j désigne la racine : rien à vérifier", (spec) => {
    expect(resolveInRepo("CLAUDE.md", spec)).toBeUndefined();
  });
});
