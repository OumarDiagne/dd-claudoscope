import { describe, expect, it } from "vitest";
import { lint } from "../src/index.js";

/**
 * Les faux secrets sont assemblés ici, préfixe et corps séparés : aucune valeur complète ne vit
 * dans le dépôt (design doc §3.4). Le corps cycle sur `alphabet` jusqu'à `length` caractères.
 */
function fake(prefix: string, length: number, alphabet = "ABCDEFGHIJ0123456789"): string {
  let body = "";
  while (body.length < length) {
    body += alphabet;
  }
  return prefix + body.slice(0, length);
}

const AWS_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const GITHUB_ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const exists = () => true;

function run(content: string, path = "CLAUDE.md") {
  return lint({ files: [{ path, content }], exists });
}

function secrets(content: string) {
  return run(content).filter((finding) => finding.ruleId === "secret");
}

describe("secret : AWS", () => {
  const key = fake("AKIA", 16, AWS_ALPHABET);

  it("détecte une clé d'accès avec sa position et un message masqué (fixture fautive)", () => {
    expect(run(`# Titre\n\nclé : ${key}\n`)).toEqual([
      {
        ruleId: "secret",
        severity: "error",
        path: "CLAUDE.md",
        line: 3,
        column: 7,
        message: "Secret détecté : clé d'accès AWS (AKIA****).",
      },
    ]);
  });

  it("détecte une clé après un signe égal et avant une ponctuation", () => {
    expect(secrets(`AWS_ACCESS_KEY_ID=${key}`)).toHaveLength(1);
    expect(secrets(`la clé ${key}, puis la suite.`)).toHaveLength(1);
  });

  it.each([
    ["trop courte", fake("AKIA", 15, AWS_ALPHABET)],
    ["trop longue", fake("AKIA", 17, AWS_ALPHABET)],
    ["en minuscules", fake("AKIA", 16, "abcdefghijklmnop")],
    ["au milieu d'un mot", `X${key}`],
    ["suivie d'un caractère de mot", `${key}_suite`],
    ["préfixe seul", "AKIA"],
    ["préfixe masqué", "AKIA****"],
  ])("ne détecte pas une clé %s (fixture saine)", (_cas, content) => {
    expect(secrets(content)).toEqual([]);
  });
});

describe("secret : GitHub", () => {
  it.each([["ghp_"], ["gho_"], ["ghu_"], ["ghs_"], ["ghr_"]])(
    "détecte le jeton %s avec son propre préfixe masqué",
    (prefix) => {
      const [finding] = secrets(`jeton : ${fake(prefix, 36, GITHUB_ALPHABET)}`);
      expect(finding).toMatchObject({
        severity: "error",
        line: 1,
        column: 9,
        message: `Secret détecté : jeton GitHub (${prefix}****).`,
      });
    },
  );

  it.each([
    ["trop court", fake("ghp_", 35, GITHUB_ALPHABET)],
    ["trop long", fake("ghp_", 37, GITHUB_ALPHABET)],
    ["préfixe inconnu", fake("ghx_", 36, GITHUB_ALPHABET)],
    ["caractère interdit", fake("ghp_", 35, GITHUB_ALPHABET).concat("-")],
    ["au milieu d'un mot", `un${fake("ghp_", 36, GITHUB_ALPHABET)}`],
    ["préfixe seul", "ghp_"],
  ])("ne détecte pas un jeton %s", (_cas, content) => {
    expect(secrets(content)).toEqual([]);
  });

  it("détecte un jeton à portée fine, à partir de 22 caractères", () => {
    const [finding] = secrets(`jeton ${fake("github_pat_", 22, GITHUB_ALPHABET)}`);
    expect(finding?.message).toBe("Secret détecté : jeton GitHub à portée fine (github_pat_****).");
    expect(secrets(fake("github_pat_", 82, GITHUB_ALPHABET))).toHaveLength(1);
    expect(secrets(fake("github_pat_", 21, GITHUB_ALPHABET))).toEqual([]);
  });
});

describe("secret : portée et position", () => {
  const aws = fake("AKIA", 16, AWS_ALPHABET);
  const github = fake("ghp_", 36, GITHUB_ALPHABET);

  it.each([
    ["texte", `clé ${aws}\n`],
    ["bloc de code", `\`\`\`\n${aws}\n\`\`\`\n`],
    ["code inline", `voir \`${aws}\`\n`],
    ["commentaire HTML", `<!-- ${aws} -->\n`],
    ["URL de lien", `[a](https://exemple.fr/${aws})\n`],
  ])("détecte un secret dans : %s", (_cas, content) => {
    expect(secrets(content)).toHaveLength(1);
  });

  it("signale chaque secret à sa position, deux motifs sur une même ligne", () => {
    const findings = secrets(`${aws} ${github}\n\n${aws}\n`);
    expect(findings.map((f) => [f.line, f.column, f.message])).toEqual([
      [1, 1, "Secret détecté : clé d'accès AWS (AKIA****)."],
      [1, 22, "Secret détecté : jeton GitHub (ghp_****)."],
      [3, 1, "Secret détecté : clé d'accès AWS (AKIA****)."],
    ]);
  });

  it("donne les mêmes constats pour CRLF, BOM et LF", () => {
    const lf = run(`# Titre\n\n${aws}\n`);
    expect(run(`\uFEFF# Titre\r\n\r\n${aws}\r\n`)).toEqual(lf);
  });

  it("trie avec les autres règles, sans les gêner", () => {
    const findings = lint({
      files: [{ path: "CLAUDE.md", content: `@absent.md ${aws}\n` }],
      exists: () => false,
    });
    expect(findings.map((f) => [f.ruleId, f.severity, f.column])).toEqual([
      ["dead-import", "error", 1],
      ["secret", "error", 12],
    ]);
  });
});

describe("secret : invariant 6, la valeur n'apparaît jamais", () => {
  it.each([
    ["AWS", fake("AKIA", 16, AWS_ALPHABET), "AKIA"],
    ["GitHub", fake("ghp_", 36, GITHUB_ALPHABET), "ghp_"],
    ["GitHub à portée fine", fake("github_pat_", 40, GITHUB_ALPHABET), "github_pat_"],
  ])("%s : ni la valeur ni son corps dans le constat", (_cas, value, prefix) => {
    const findings = secrets(`avant ${value} après\n`);
    expect(findings).toHaveLength(1);
    const serialized = JSON.stringify(findings);
    expect(serialized).not.toContain(value);
    expect(serialized).not.toContain(value.slice(prefix.length));
    expect(serialized).toContain(`${prefix}****`);
  });
});
