import { describe, expect, it } from "vitest";
import { textZones } from "../src/parse.js";
import { normalize, positionAt } from "../src/source.js";

/** Texte brut de chaque zone, pour des assertions lisibles. */
function zoneTexts(source: string): string[] {
  return textZones(source).map((zone) => source.slice(zone.start, zone.end));
}

describe("normalize", () => {
  it("retire le BOM UTF-8", () => {
    expect(normalize("\uFEFF# Titre")).toBe("# Titre");
  });

  it("ramène CRLF et CR isolé à LF", () => {
    expect(normalize("a\r\nb\rc\n")).toBe("a\nb\nc\n");
  });

  it("laisse intact un texte déjà normalisé", () => {
    expect(normalize("a\nb\n")).toBe("a\nb\n");
  });
});

describe("positionAt", () => {
  const source = "ab\ncd\n\nef";

  it.each([
    [0, 1, 1],
    [1, 1, 2],
    [3, 2, 1],
    [4, 2, 2],
    [6, 3, 1],
    [7, 4, 1],
    [9, 4, 3],
  ])("décalage %i : ligne %i, colonne %i", (offset, line, column) => {
    expect(positionAt(source, offset)).toEqual({ line, column });
  });
});

describe("textZones", () => {
  it("ne renvoie rien pour un fichier vide", () => {
    expect(textZones("")).toEqual([]);
  });

  it("renvoie le texte d'un paragraphe, titres, listes et citations compris", () => {
    const source = "# Titre\n\nUn paragraphe.\n\n- @a.md\n\n> citation\n";
    expect(zoneTexts(source)).toEqual(["Titre", "Un paragraphe.", "@a.md", "citation"]);
  });

  it("exclut le code inline", () => {
    expect(zoneTexts("voir `@a.md` ici")).toEqual(["voir ", " ici"]);
  });

  it("exclut les blocs de code délimités", () => {
    expect(zoneTexts("avant\n\n```\n@a.md\n```\n\naprès\n")).toEqual(["avant", "après"]);
  });

  it("exclut les blocs de code indentés", () => {
    expect(zoneTexts("avant\n\n    @a.md\n\naprès\n")).toEqual(["avant", "après"]);
  });

  it("exclut les commentaires HTML, en bloc comme en ligne", () => {
    const source = "<!--\n@a.md\n-->\n\ntexte <!-- @b.md --> suite\n";
    expect(zoneTexts(source)).toEqual(["texte ", " suite"]);
  });

  it("garde le texte brut, échappements compris", () => {
    expect(zoneTexts("@docs/mon\\ fichier.md")).toEqual(["@docs/mon\\ fichier.md"]);
  });

  it("garde un texte multiligne dans une seule zone", () => {
    expect(zoneTexts("ligne un\n@a.md\n")).toEqual(["ligne un\n@a.md"]);
  });
});
