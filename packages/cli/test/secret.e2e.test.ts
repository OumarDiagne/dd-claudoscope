/**
 * Tests de bout en bout de la règle `secret` (gate 3) : un dépôt temporaire avec un secret de
 * chaque famille, rendu par le CLI. La valeur brute ne doit apparaître nulle part (invariant 6).
 * Les faux secrets sont assemblés ici : aucune valeur complète ne vit dans le dépôt.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EXIT_FINDINGS, EXIT_OK, run } from "../src/main.js";
import { capture, fake } from "./helpers.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claudoscope-secret-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function write(files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const MIXED = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** En-tête de clé privée, assemblé par morceaux. */
const KEY_HEADER = `${"-----BEGIN "}${"RSA "}${"PRIVATE KEY"}${"-----"}`;
const KEY_BODY = fake("", 64, "qrstuvwxyz0123456789+/");

/** Un faux secret par famille : [nom, valeur complète, corps à ne jamais voir, préfixe masqué]. */
const SECRETS: [string, string, string, string][] = [
  ["AWS", fake("AKIA", 16, UPPER), fake("", 16, UPPER), "AKIA****"],
  ["GitHub", fake("ghp_", 36, MIXED), fake("", 36, MIXED), "ghp_****"],
  ["GitHub à portée fine", fake("github_pat_", 30, MIXED), fake("", 30, MIXED), "github_pat_****"],
  ["GitLab", fake("glpat-", 24, "abcXYZ019_-"), fake("", 24, "abcXYZ019_-"), "glpat-****"],
  ["npm", fake("npm_", 36, MIXED), fake("", 36, MIXED), "npm_****"],
  [
    "Anthropic",
    fake("sk-ant-", 50, "abcdef012345-_XYZ"),
    fake("", 50, "abcdef012345-_XYZ"),
    "sk-ant-****",
  ],
  [
    "Slack",
    fake("xoxb-", 24, "0123456789abcdXYZ-"),
    fake("", 24, "0123456789abcdXYZ-"),
    "xoxb-****",
  ],
];

/** Un secret de chaque famille, dans des contextes variés : texte, code inline, bloc, HTML. */
function writeTousLesMotifs(): void {
  const [aws, github, fine, gitlab, npm, anthropic, slack] = SECRETS.map(([, value]) => value);
  write({
    "CLAUDE.md": [
      "# Projet",
      "",
      `Clé AWS : ${aws}`,
      `Jeton GitHub inline : \`${github}\``,
      "",
      "```",
      `npm : ${npm}`,
      KEY_HEADER,
      KEY_BODY,
      "```",
      "",
      `<!-- Anthropic : ${anthropic} -->`,
      `Slack : ${slack}`,
      `GitLab : ${gitlab} et à portée fine : ${fine}`,
      "",
    ].join("\n"),
  });
}

/**
 * Les en-têtes de clé privée sont remplacés avant le snapshot : le fichier de snapshot, lui
 * aussi dans le dépôt, ne doit contenir aucun motif de secret écrit en toutes lettres.
 */
function forSnapshot(output: string): string {
  return output.replaceAll(KEY_HEADER, "<en-tête de clé privée>");
}

describe("secret : un secret de chaque famille", () => {
  it("rend le texte attendu, tous masqués, et renvoie 1", () => {
    writeTousLesMotifs();
    const io = capture();
    expect(run([root], io)).toBe(EXIT_FINDINGS);
    expect(io.err).toBe("");
    expect(forSnapshot(io.out)).toMatchSnapshot();
  });

  it("rend le JSON attendu, tous masqués, et renvoie 1", () => {
    writeTousLesMotifs();
    const io = capture();
    expect(run([root, "--format", "json"], io)).toBe(EXIT_FINDINGS);
    expect(io.err).toBe("");
    expect(forSnapshot(io.out)).toMatchSnapshot();
  });

  it("signale les huit secrets, tous en erreur", () => {
    writeTousLesMotifs();
    const io = capture();
    run([root, "--format", "json"], io);
    const findings = JSON.parse(io.out) as { ruleId: string; severity: string }[];
    expect(findings).toHaveLength(8);
    expect(findings.every((f) => f.ruleId === "secret" && f.severity === "error")).toBe(true);
  });
});

describe("secret : la valeur brute n'apparaît jamais (invariant 6)", () => {
  it.each(SECRETS)(
    "%s : absente du texte, du JSON et de la sortie d'erreur",
    (_famille, value, body, masked) => {
      writeTousLesMotifs();
      for (const args of [[], ["--format", "json"], ["--fail-on", "warn"]]) {
        const io = capture();
        expect(run([root, ...args], io)).toBe(EXIT_FINDINGS);
        for (const output of [io.out, io.err]) {
          expect(output).not.toContain(value);
          expect(output).not.toContain(body);
        }
      }
      const io = capture();
      run([root], io);
      expect(io.out).toContain(masked);
    },
  );

  it("le corps d'une clé privée n'est jamais recopié", () => {
    writeTousLesMotifs();
    const io = capture();
    run([root, "--format", "json"], io);
    expect(io.out).not.toContain(KEY_BODY.slice(0, 16));
    expect(io.out).toContain(KEY_HEADER);
  });
});

describe("secret : gate 3, où qu'il se trouve, le code vaut 1", () => {
  const github = fake("ghp_", 36, MIXED);

  it.each([
    ["texte", `clé ${github}\n`],
    ["bloc de code", `\`\`\`\n${github}\n\`\`\`\n`],
    ["code inline", `voir \`${github}\`\n`],
    ["commentaire HTML", `<!-- ${github} -->\n`],
  ])("secret dans : %s", (_cas, content) => {
    write({ "CLAUDE.md": content });
    const io = capture();
    expect(run([root], io)).toBe(EXIT_FINDINGS);
    expect(io.out).toContain("secret");
    expect(io.out).not.toContain(github);
  });

  it("une clé privée dans un bloc de code donne le code 1", () => {
    write({ "CLAUDE.md": `\`\`\`\n${KEY_HEADER}\n${KEY_BODY}\n\`\`\`\n` });
    expect(run([root], capture())).toBe(EXIT_FINDINGS);
  });

  it("le préfixe générique sk- seul ne déclenche rien", () => {
    write({ "CLAUDE.md": `${fake("sk-", 48, "abcdefXYZ0123456789")}\n` });
    const io = capture();
    expect(run([root], io)).toBe(EXIT_OK);
    expect(io.out).toBe("0 erreur(s), 0 avertissement(s)\n");
  });

  it("un dépôt sans secret donne 0", () => {
    write({ "CLAUDE.md": "# Projet\n\nUne clé AKIA**** masquée et un préfixe ghp_ seul.\n" });
    expect(run([root], capture())).toBe(EXIT_OK);
  });
});
