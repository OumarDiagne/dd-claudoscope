import { describe, expect, it } from "vitest";
import { isTargetFile, lint } from "../src/index.js";
import { RULES } from "../src/rules/index.js";

/** `exists` qui ne connaît que les chemins donnés, casse comprise. */
function existsIn(...paths: string[]): (path: string) => boolean {
  const known = new Set(paths);
  return (path) => known.has(path);
}

/** `exists` qui échoue si on l'appelle : prouve qu'un chemin n'est jamais vérifié. */
function neverCalled(path: string): boolean {
  throw new Error(`exists ne doit pas être appelé, reçu : ${path}`);
}

const SAINE = "# Projet\n\nVoir @docs/a.md pour la suite.\n";
const FAUTIVE = SAINE;

describe("dead-import : fixtures", () => {
  it("ne signale rien quand le fichier importé existe", () => {
    const files = [{ path: "CLAUDE.md", content: SAINE }];
    expect(lint({ files, exists: existsIn("docs/a.md") })).toEqual([]);
  });

  it("signale un import mort avec sa position", () => {
    const files = [{ path: "CLAUDE.md", content: FAUTIVE }];
    expect(lint({ files, exists: existsIn() })).toEqual([
      {
        ruleId: "dead-import",
        severity: "error",
        path: "CLAUDE.md",
        line: 3,
        column: 6,
        message: "Import mort : « @docs/a.md » ne mène à aucun fichier (docs/a.md).",
      },
    ]);
  });
});

describe("dead-import : ce qui n'est pas un import", () => {
  it.each([
    ["code inline", "voir `@absent.md` ici\n"],
    ["bloc de code", "```\n@absent.md\n```\n"],
    ["commentaire HTML", "<!-- @absent.md -->\n"],
    ["commentaire HTML en ligne", "texte <!-- @absent.md --> suite\n"],
    ["adresse e-mail", "écrire à nom@absent.md\n"],
    ["chemin entre guillemets", "voir @\"absent.md\" et @'absent.md'\n"],
    ["arobase seul", "un @ isolé\n"],
    ["ancre seule", "voir @#section\n"],
  ])("%s", (_cas, content) => {
    const files = [{ path: "CLAUDE.md", content }];
    expect(lint({ files, exists: existsIn() })).toEqual([]);
  });
});

describe("dead-import : lecture du chemin", () => {
  const run = (content: string, exists: (path: string) => boolean, path = "CLAUDE.md") =>
    lint({ files: [{ path, content }], exists });

  it("reconnaît un import en début de ligne et en liste", () => {
    const findings = run("@a.md\n- @b.md\n", existsIn());
    expect(findings.map((f) => [f.line, f.column])).toEqual([
      [1, 1],
      [2, 3],
    ]);
  });

  it("signale plusieurs imports d'une même ligne à leur colonne", () => {
    const findings = run("@a.md et @b.md\n", existsIn());
    expect(findings.map((f) => f.column)).toEqual([1, 10]);
  });

  it("lit l'espace échappée dans le chemin", () => {
    expect(run("@docs/mon\\ fichier.md\n", existsIn("docs/mon fichier.md"))).toEqual([]);
  });

  it("retire l'ancre avant de vérifier le fichier", () => {
    expect(run("@docs/a.md#section\n", existsIn("docs/a.md"))).toEqual([]);
  });

  it("respecte la casse", () => {
    const findings = run("@Docs/a.md\n", existsIn("docs/a.md"));
    expect(findings).toHaveLength(1);
  });

  it("résout le chemin par rapport au fichier qui le contient", () => {
    expect(run("@../x.md\n", existsIn("x.md"), "sub/CLAUDE.md")).toEqual([]);
    expect(run("@y.md\n", existsIn("sub/y.md"), "sub/CLAUDE.md")).toEqual([]);
  });

  it.each([
    ["absolu", "@/etc/hosts"],
    ["dossier personnel", "@~/.claude/notes.md"],
    ["lettre de lecteur", "@C:/docs/a.md"],
    ["remontée au-dessus de la racine", "@../../x.md"],
  ])("ne vérifie jamais un chemin hors du dépôt : %s", (_cas, content) => {
    expect(run(`${content}\n`, neverCalled, "sub/CLAUDE.md")).toEqual([]);
  });

  it("donne les mêmes constats pour CRLF, BOM et LF", () => {
    const lf = run("# Titre\n\n@a.md\n", existsIn());
    expect(run("\uFEFF# Titre\r\n\r\n@a.md\r\n", existsIn())).toEqual(lf);
  });
});

describe("lint : ordre des constats", () => {
  it("trie par chemin, ligne, colonne puis règle, par unités de code", () => {
    const files = [
      { path: "b/CLAUDE.md", content: "@x.md\n" },
      { path: "CLAUDE.md", content: "@y.md @z.md\n\n@w.md\n" },
      { path: "B/CLAUDE.md", content: "@v.md\n" },
    ];
    const order = lint({ files, exists: existsIn() }).map((f) => [f.path, f.line, f.column]);
    expect(order).toEqual([
      ["B/CLAUDE.md", 1, 1],
      ["CLAUDE.md", 1, 1],
      ["CLAUDE.md", 1, 7],
      ["CLAUDE.md", 3, 1],
      ["b/CLAUDE.md", 1, 1],
    ]);
  });
});

describe("règles", () => {
  it("chaque règle a un identifiant unique, une gravité et une documentation d'une ligne", () => {
    const ids = RULES.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const rule of RULES) {
      expect(["error", "warn"]).toContain(rule.severity);
      expect(rule.docs).not.toContain("\n");
      expect(rule.docs.length).toBeGreaterThan(0);
    }
  });
});

describe("isTargetFile", () => {
  it.each([
    ["CLAUDE.md", true],
    [".claude/CLAUDE.md", true],
    ["packages/core/CLAUDE.md", true],
    ["claude.md", false],
    ["CLAUDE.md.bak", false],
    ["docs/MYCLAUDE.md", false],
    ["README.md", false],
    [".claude/rules/a.md", false],
  ])("%s : %s", (path, expected) => {
    expect(isTargetFile(path)).toBe(expected);
  });
});

describe("dead-import : `_` d'un nom de fichier lus comme une emphase", () => {
  const run = (content: string, exists: (path: string) => boolean) =>
    lint({ files: [{ path: "CLAUDE.md", content }], exists });

  it.each([
    ["dossier en gras", "Voir @docs/__tests__/a.md ici", "docs/__tests__/a.md"],
    ["fichier en gras", "@pkg/__init__.py", "pkg/__init__.py"],
    ["dès le début du chemin", "@__tests__/a.md", "__tests__/a.md"],
    ["emphase simple", "@docs/_prive_/a.md", "docs/_prive_/a.md"],
    ["deux fois", "@a/__b__/__c__/d.md", "a/__b__/__c__/d.md"],
    ["dans un gras en *", "**@docs/__tests__/a.md**", "docs/__tests__/a.md"],
  ])("lit le chemin entier : %s", (_cas, content, path) => {
    expect(run(`${content}\n`, existsIn(path))).toEqual([]);
    expect(run(`${content}\n`, existsIn()).map((f) => f.message)).toEqual([
      `Import mort : « @${path} » ne mène à aucun fichier (${path}).`,
    ]);
  });

  it.each([
    ["gras collé après le chemin", "@a.md**note**"],
    ["chemin en gras", "**@a.md** et __@a.md__"],
    ["code collé après le chemin", "@a.md`code`"],
    ["texte d'un lien", "[@a.md](https://exemple.fr)"],
  ])("s'arrête où finit le chemin : %s", (_cas, content) => {
    expect(run(`${content}\n`, existsIn("a.md"))).toEqual([]);
  });

  it("ne relit pas une emphase déjà traversée par un chemin", () => {
    const content = "@docs/__@scope__/x.md\n";
    expect(run(content, existsIn("docs/__@scope__/x.md"))).toEqual([]);
    expect(run(content, existsIn()).map((f) => f.column)).toEqual([1]);
  });

  it("lit une espace échappée au-delà de l'emphase", () => {
    expect(run("@a/__b__/c\\ d.md\n", existsIn("a/__b__/c d.md"))).toEqual([]);
  });

  it("ne signale qu'une fois un import situé dans une emphase voisine", () => {
    const findings = run("texte __voir @x.md ici__ et @y.md\n", existsIn());
    expect(findings.map((f) => f.column)).toEqual([14, 29]);
  });
});
