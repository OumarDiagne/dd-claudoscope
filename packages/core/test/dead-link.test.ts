import { describe, expect, it } from "vitest";
import { lint } from "../src/index.js";

/** `exists` qui ne connaît que les chemins donnés, casse comprise. */
function existsIn(...paths: string[]): (path: string) => boolean {
  const known = new Set(paths);
  return (path) => known.has(path);
}

/** `exists` qui échoue si on l'appelle : prouve qu'une cible n'est jamais vérifiée. */
function neverCalled(path: string): boolean {
  throw new Error(`exists ne doit pas être appelé, reçu : ${path}`);
}

function run(content: string, exists: (path: string) => boolean, path = "CLAUDE.md") {
  return lint({ files: [{ path, content }], exists });
}

const SAINE = "# Projet\n\nVoir [le guide](docs/guide.md#install) pour la suite.\n";
const FAUTIVE = SAINE;

describe("dead-link : fixtures", () => {
  it("ne signale rien quand le fichier existe, quelle que soit l'ancre", () => {
    expect(run(SAINE, existsIn("docs/guide.md"))).toEqual([]);
  });

  it("signale un lien mort `x.md#ancre` avec sa position (gate 2)", () => {
    expect(run(FAUTIVE, existsIn())).toEqual([
      {
        ruleId: "dead-link",
        severity: "warn",
        path: "CLAUDE.md",
        line: 3,
        column: 6,
        message: "Lien mort : « docs/guide.md#install » ne mène à aucun fichier (docs/guide.md).",
      },
    ]);
  });
});

describe("dead-link : ce qui n'est pas vérifié", () => {
  it.each([
    ["URL externe", "[a](https://exemple.fr/a.md)"],
    ["lien mailto", "[a](mailto:nom@exemple.md)"],
    ["ancre seule", "[a](#section)"],
    ["image", "![alt](absent.md)"],
    ["cible sans .md", "[a](docs/) et [b](x.txt) et [c](autre)"],
    ["cible vide", "[a]()"],
    ["code inline", "voir `[a](absent.md)` ici"],
    ["bloc de code", "```\n[a](absent.md)\n```"],
    ["commentaire HTML", "<!-- [a](absent.md) -->"],
    ["chemin absolu", "[a](/etc/absent.md)"],
    ["dossier personnel", "[a](~/absent.md)"],
    ["lettre de lecteur", "[a](C:/docs/absent.md)"],
    ["URL sans schéma vers l'extérieur", "[a](//exemple.fr/absent.md)"],
  ])("%s", (_cas, content) => {
    expect(run(`${content}\n`, neverCalled)).toEqual([]);
  });

  it("ne vérifie jamais une remontée au-dessus de la racine", () => {
    expect(run("[a](../../x.md)\n", neverCalled, "sub/CLAUDE.md")).toEqual([]);
  });
});

describe("dead-link : lecture de la cible", () => {
  it("décode %20 avant de vérifier le fichier", () => {
    expect(run("[a](docs/mon%20fichier.md)\n", existsIn("docs/mon fichier.md"))).toEqual([]);
  });

  it("garde la cible telle quelle quand le %xx est invalide, sans planter", () => {
    expect(run("[a](mauvais%zz.md)\n", existsIn("mauvais%zz.md"))).toEqual([]);
    expect(run("[a](mauvais%zz.md)\n", existsIn())).toHaveLength(1);
  });

  it("lit une cible entre chevrons avec espaces", () => {
    expect(run("[a](<mon fichier.md>)\n", existsIn("mon fichier.md"))).toEqual([]);
  });

  it("ignore le titre du lien", () => {
    expect(run('[a](x.md "titre")\n', existsIn("x.md"))).toEqual([]);
  });

  it("accepte une extension en majuscules, en exigeant la casse du chemin", () => {
    expect(run("[a](LISEZMOI.MD)\n", existsIn("LISEZMOI.MD"))).toEqual([]);
    expect(run("[a](LISEZMOI.MD)\n", existsIn("lisezmoi.md"))).toHaveLength(1);
  });

  it("respecte la casse du chemin", () => {
    expect(run("[a](Docs/a.md)\n", existsIn("docs/a.md"))).toHaveLength(1);
  });

  it("résout la cible par rapport au fichier qui la contient", () => {
    expect(run("[a](../x.md)\n", existsIn("x.md"), "sub/CLAUDE.md")).toEqual([]);
    expect(run("[a](y.md)\n", existsIn("sub/y.md"), "sub/CLAUDE.md")).toEqual([]);
  });
});

describe("dead-link : positions et définitions", () => {
  it("signale chaque lien à la colonne de son `[`", () => {
    const findings = run("[a](x.md) et [b](y.md)\n", existsIn());
    expect(findings.map((f) => [f.line, f.column])).toEqual([
      [1, 1],
      [1, 14],
    ]);
  });

  it("signale une définition de lien à sa position", () => {
    const findings = run("Texte.\n\n[ref]: absent.md\n", existsIn());
    expect(findings.map((f) => [f.line, f.column])).toEqual([[3, 1]]);
  });

  it("une référence et sa définition ne donnent qu'un constat", () => {
    expect(run("Voir [texte][ref].\n\n[ref]: absent.md\n", existsIn())).toHaveLength(1);
  });

  it("donne les mêmes constats pour CRLF, BOM et LF", () => {
    const lf = run("# Titre\n\n[a](x.md)\n", existsIn());
    expect(run("\uFEFF# Titre\r\n\r\n[a](x.md)\r\n", existsIn())).toEqual(lf);
  });
});

describe("dead-link : cohabitation avec les autres règles", () => {
  it("se trie avec dead-import par colonne, sans interférer", () => {
    const findings = run("@a.md [b](b.md)\n", existsIn());
    expect(findings.map((f) => [f.ruleId, f.severity, f.column])).toEqual([
      ["dead-import", "error", 1],
      ["dead-link", "warn", 7],
    ]);
  });

  it("une cible .md dans le texte d'un import n'est pas un lien", () => {
    expect(run("@docs/a.md\n", existsIn("docs/a.md"))).toEqual([]);
  });
});
