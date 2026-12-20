import { describe, expect, it } from "vitest";
import { parse } from "../src/parse.js";
import { normalize, positionAt } from "../src/source.js";

/** Texte brut de chaque zone, pour des assertions lisibles. */
function zoneTexts(source: string): string[] {
  return parse(source).zones.map((zone) => source.slice(zone.start, zone.end));
}

/** Cible et position (ligne:colonne n'étant pas utile ici, le décalage) de chaque lien. */
function links(source: string): [string, number][] {
  return parse(source).links.map((link) => [link.url, link.start]);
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

describe("parse : liens", () => {
  it("ne renvoie rien pour un fichier vide", () => {
    expect(parse("")).toEqual({ zones: [], links: [] });
  });

  it("lit un lien avec sa cible et le décalage de son `[`", () => {
    expect(links("Voir [le guide](docs/guide.md) ici")).toEqual([["docs/guide.md", 5]]);
  });

  it("garde l'ancre dans la cible et ignore le titre", () => {
    expect(links('[a](x.md#section "titre")')).toEqual([["x.md#section", 0]]);
  });

  it("lit une cible entre chevrons, avec espaces", () => {
    expect(links("[a](<mon fichier.md>)")).toEqual([["mon fichier.md", 0]]);
  });

  it("garde les %xx de la cible tels quels", () => {
    expect(links("[a](mon%20fichier.md)")).toEqual([["mon%20fichier.md", 0]]);
  });

  it("lit une définition de lien, au début de la ligne", () => {
    expect(links("[ref]: docs/a.md\n")).toEqual([["docs/a.md", 0]]);
  });

  it("ne compte pas l'usage d'une référence, seulement sa définition", () => {
    expect(links("Voir [texte][ref].\n\n[ref]: a.md\n")).toEqual([["a.md", 20]]);
  });

  it("lit un lien d'autolien avec son schéma", () => {
    expect(links("<https://exemple.fr/a.md>")).toEqual([["https://exemple.fr/a.md", 0]]);
  });

  it("ignore les images, mais lit le lien qui les entoure", () => {
    expect(links("![alt](image.md)")).toEqual([]);
    expect(links("[![alt](image.png)](page.md)")).toEqual([["page.md", 0]]);
  });

  it.each([
    ["code inline", "voir `[a](x.md)` ici"],
    ["bloc de code", "```\n[a](x.md)\n```\n"],
    ["bloc indenté", "    [a](x.md)\n"],
    ["commentaire HTML", "<!-- [a](x.md) -->\n"],
  ])("ignore un lien dans : %s", (_cas, source) => {
    expect(links(source)).toEqual([]);
  });

  it("garde le texte d'un lien comme zone de texte", () => {
    expect(zoneTexts("[le guide](x.md)")).toEqual(["le guide"]);
  });
});

describe("parse : zones de texte", () => {
  it("ne renvoie aucune zone pour un fichier vide", () => {
    expect(parse("").zones).toEqual([]);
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
