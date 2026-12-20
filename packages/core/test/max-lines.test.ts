import { describe, expect, it } from "vitest";
import { DEFAULT_MAX_LINES, lint } from "../src/index.js";

const exists = () => false;

/** Contenu de `count` lignes, avec ou sans saut de ligne final. */
function lines(count: number, { finalNewline = true } = {}): string {
  const body = Array.from({ length: count }, (_, index) => `ligne ${index + 1}`).join("\n");
  return count > 0 && finalNewline ? `${body}\n` : body;
}

function run(content: string, maxLines?: number, path = "CLAUDE.md") {
  return lint({ files: [{ path, content }], exists, maxLines });
}

describe("max-lines : fixtures", () => {
  it("la valeur par défaut est 200", () => {
    expect(DEFAULT_MAX_LINES).toBe(200);
  });

  it("ne signale rien à 200 lignes (fixture saine)", () => {
    expect(run(lines(200))).toEqual([]);
  });

  it("signale un avertissement à 201 lignes (fixture fautive)", () => {
    expect(run(lines(201))).toEqual([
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

describe("max-lines : comptage", () => {
  it("ne compte pas le saut de ligne final", () => {
    expect(run(lines(200, { finalNewline: true }))).toEqual([]);
    expect(run(lines(200, { finalNewline: false }))).toEqual([]);
  });

  it("compte 201 lignes avec ou sans saut de ligne final", () => {
    expect(run(lines(201, { finalNewline: false }))).toHaveLength(1);
    expect(run(lines(201, { finalNewline: true }))).toHaveLength(1);
  });

  it("une ligne vide en fin de fichier compte comme une ligne", () => {
    expect(run(`${lines(200)}\n`)).toHaveLength(1);
  });

  it("ne signale pas un fichier vide", () => {
    expect(run("")).toEqual([]);
  });

  it("donne le même résultat pour CRLF, BOM et LF", () => {
    const lf = run(lines(201));
    expect(run(`\uFEFF${lines(201).replaceAll("\n", "\r\n")}`)).toEqual(lf);
  });

  it("lit tout le fichier, blocs de code compris", () => {
    const content = `\`\`\`\n${lines(200)}\`\`\`\n`;
    expect(run(content)).toHaveLength(1);
  });
});

describe("max-lines : seuil", () => {
  it("respecte un seuil personnalisé", () => {
    expect(run(lines(3), 3)).toEqual([]);
    const findings = run(lines(4), 3);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      line: 4,
      message: "Fichier trop long : 4 lignes (maximum 3).",
    });
  });

  it("un seuil explicite remplace la valeur par défaut", () => {
    expect(run(lines(201), 500)).toEqual([]);
  });

  it("s'applique à chaque fichier, avec son propre chemin", () => {
    const files = [
      { path: "b/CLAUDE.md", content: lines(5) },
      { path: "CLAUDE.md", content: lines(2) },
      { path: "a/CLAUDE.md", content: lines(5) },
    ];
    const findings = lint({ files, exists, maxLines: 3 });
    expect(findings.map((f) => f.path)).toEqual(["a/CLAUDE.md", "b/CLAUDE.md"]);
  });
});

describe("max-lines : cohabitation avec dead-import", () => {
  it("les deux règles se trient par ligne, sans se gêner", () => {
    const content = `# Titre\n\n@absent.md\n${lines(5)}`;
    const findings = run(content, 4);
    expect(findings.map((f) => [f.ruleId, f.severity, f.line, f.column])).toEqual([
      ["dead-import", "error", 3, 1],
      ["max-lines", "warn", 5, 1],
    ]);
  });
});
