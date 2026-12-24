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

describe("secret : GitLab", () => {
  const alphabet = "abcXYZ019_-";

  it("détecte un jeton à partir de 20 caractères, avec un préfixe masqué", () => {
    const [finding] = secrets(`jeton ${fake("glpat-", 20, alphabet)}`);
    expect(finding).toMatchObject({
      severity: "error",
      column: 7,
      message: "Secret détecté : jeton GitLab (glpat-****).",
    });
    expect(secrets(fake("glpat-", 40, alphabet))).toHaveLength(1);
  });

  it.each([
    ["trop court", fake("glpat-", 19, alphabet)],
    ["interrompu par un caractère interdit", `${fake("glpat-", 10, alphabet)}.${"a".repeat(10)}`],
    ["au milieu d'un mot", `x${fake("glpat-", 20, alphabet)}`],
    ["préfixe seul", "glpat-"],
  ])("ne détecte pas un jeton %s", (_cas, content) => {
    expect(secrets(content)).toEqual([]);
  });
});

describe("secret : npm", () => {
  const alphabet = "abcdefXYZ0123456789";

  it("détecte un jeton de 36 caractères, y compris dans une ligne .npmrc", () => {
    const token = fake("npm_", 36, alphabet);
    const [finding] = secrets(`//registre.exemple/:_authToken=${token}`);
    expect(finding?.message).toBe("Secret détecté : jeton npm (npm_****).");
    expect(secrets(token)).toHaveLength(1);
  });

  it.each([
    ["trop court", fake("npm_", 35, alphabet)],
    ["trop long", fake("npm_", 37, alphabet)],
    ["avec un tiret", fake("npm_", 35, alphabet).concat("-")],
    ["au milieu d'un nom", `mon_${fake("npm_", 36, alphabet)}`],
    ["préfixe seul", "npm_"],
  ])("ne détecte pas un jeton %s", (_cas, content) => {
    expect(secrets(content)).toEqual([]);
  });
});

describe("secret : Anthropic", () => {
  const alphabet = "abcdef012345-_XYZ";

  it("détecte une clé de 40 caractères ou plus après sk-ant-", () => {
    const [finding] = secrets(`ANTHROPIC_API_KEY=${fake("sk-ant-", 40, alphabet)}`);
    expect(finding).toMatchObject({
      column: 19,
      message: "Secret détecté : clé d'API Anthropic (sk-ant-****).",
    });
    expect(secrets(fake("sk-ant-api03-", 90, alphabet))).toHaveLength(1);
  });

  it.each([
    ["trop courte", fake("sk-ant-", 39, alphabet)],
    ["au milieu d'un mot", `x${fake("sk-ant-", 40, alphabet)}`],
    ["préfixe seul", "sk-ant-"],
    ["préfixe générique sk- exclu", fake("sk-", 48, "abcdefXYZ0123456789")],
    ["clé de projet sk-proj- hors liste", fake("sk-proj-", 48, "abcdefXYZ0123456789")],
  ])("ne détecte pas une clé %s", (_cas, content) => {
    expect(secrets(content)).toEqual([]);
  });
});

describe("secret : Slack", () => {
  const alphabet = "0123456789abcdXYZ-";

  it.each([["xoxb-"], ["xoxp-"], ["xoxa-"], ["xoxr-"], ["xoxs-"]])(
    "détecte le jeton %s avec son propre préfixe masqué",
    (prefix) => {
      const [finding] = secrets(`jeton : ${fake(prefix, 24, alphabet)}`);
      expect(finding).toMatchObject({
        column: 9,
        message: `Secret détecté : jeton Slack (${prefix}****).`,
      });
    },
  );

  it.each([
    ["trop court (9 caractères)", fake("xoxb-", 9, alphabet)],
    ["de type inconnu", fake("xoxz-", 24, alphabet)],
    ["au milieu d'un mot", `x${fake("xoxb-", 24, alphabet)}`],
    ["préfixe seul", "xoxb-"],
  ])("ne détecte pas un jeton %s", (_cas, content) => {
    expect(secrets(content)).toEqual([]);
  });

  it("détecte un jeton à partir de 10 caractères", () => {
    expect(secrets(fake("xoxb-", 10, alphabet))).toHaveLength(1);
  });
});

describe("secret : clés privées", () => {
  /** En-tête assemblé en deux morceaux : aucune valeur complète dans le dépôt. */
  function header(type: string, end = ""): string {
    return `${"-----BEGIN "}${type}${"PRIVATE KEY"}${end}${"-----"}`;
  }

  it.each([
    ["sans type", ""],
    ["RSA", "RSA "],
    ["EC", "EC "],
    ["DSA", "DSA "],
    ["OPENSSH", "OPENSSH "],
    ["chiffrée", "ENCRYPTED "],
  ])("détecte l'en-tête d'une clé privée %s et le montre tel quel", (_cas, type) => {
    const value = header(type);
    const [finding] = secrets(`avant\n${value}\ncorps\n`);
    expect(finding).toMatchObject({
      severity: "error",
      line: 2,
      column: 1,
      message: `Secret détecté : clé privée (${value}).`,
    });
  });

  it("détecte l'en-tête d'une clé PGP", () => {
    expect(secrets(header("PGP ", " BLOCK"))).toHaveLength(1);
  });

  it("ne recopie jamais le corps de la clé", () => {
    const corps = fake("", 64, "abcdefXYZ0123456789+/");
    const findings = secrets(`${header("RSA ")}\n${corps}\n`);
    expect(findings).toHaveLength(1);
    expect(JSON.stringify(findings)).not.toContain(corps.slice(0, 16));
  });

  it("détecte un en-tête dans un bloc de code et dans un commentaire HTML", () => {
    expect(secrets(`\`\`\`\n${header("RSA ")}\n\`\`\`\n`)).toHaveLength(1);
    expect(secrets(`<!-- ${header("EC ")} -->\n`)).toHaveLength(1);
  });

  it.each([
    ["clé publique", "-----BEGIN PUBLIC KEY-----"],
    ["certificat", "-----BEGIN CERTIFICATE-----"],
    ["fin de clé privée seule", header("RSA ").replace("BEGIN", "END")],
    ["type inconnu", header("INCONNU ")],
    ["description en prose", "une clé privée au format PEM"],
  ])("ne détecte pas : %s", (_cas, content) => {
    expect(secrets(content)).toEqual([]);
  });
});

describe("secret : invariant 6, tous les motifs", () => {
  it.each([
    ["GitLab", fake("glpat-", 30, "abcXYZ019_-"), "glpat-"],
    ["npm", fake("npm_", 36, "abcdefXYZ0123456789"), "npm_"],
    ["Anthropic", fake("sk-ant-", 60, "abcdef012345-_XYZ"), "sk-ant-"],
    ["Slack", fake("xoxb-", 24, "0123456789abcdXYZ-"), "xoxb-"],
  ])("%s : ni la valeur ni son corps dans le constat", (_cas, value, prefix) => {
    const findings = secrets(`avant ${value} après\n`);
    expect(findings).toHaveLength(1);
    const serialized = JSON.stringify(findings);
    expect(serialized).not.toContain(value);
    expect(serialized).not.toContain(value.slice(prefix.length));
    expect(serialized).toContain(`${prefix}****`);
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

describe("secret : invariant 6, les autres règles ne divulguent rien", () => {
  const body = fake("", 36, GITHUB_ALPHABET);
  const token = `ghp_${body}`;

  it.each([
    ["import", `@${token}`, "dead-import"],
    ["import dans un dossier", `@docs/${token}.md`, "dead-import"],
    ["import, séparateur encodé en %xx", `@docs%2F${token}.md`, "dead-import"],
    ["import, préfixe encodé en %xx", `@%67hp_${body}.md`, "dead-import"],
    ["import, `%` invalide", `@50%/docs%2F${token}.md`, "dead-import"],
    ["lien", `[x](${token}.md)`, "dead-link"],
    ["ancre d'un lien", `[x](absent.md#${token})`, "dead-link"],
    ["préfixe encodé en %xx", `[x](%67hp_${body}.md)`, "dead-link"],
    ["séparateur encodé en %xx", `[x](docs%2F${token}.md)`, "dead-link"],
    ["`%` invalide dans l'ancre, séparateur encodé", `[x](docs%2F${token}.md#100%)`, "dead-link"],
    ["`%` invalide dans l'ancre, préfixe encodé", `[x](%67hp_${body}.md#100%)`, "dead-link"],
    ["`%` invalide dans le chemin", `[x](50%/docs%2F${token}.md)`, "dead-link"],
    ["octet invalide collé au jeton", `[x](docs%2F%FF${token}.md)`, "dead-link"],
    ["préfixe encodé en entité", `[x](&#103;hp_${body}.md)`, "dead-link"],
  ])("%s", (_cas, content, ruleId) => {
    const findings = lint({
      files: [{ path: "CLAUDE.md", content: `${content}\n` }],
      exists: () => false,
    });
    expect(findings.map((finding) => finding.ruleId)).toContain(ruleId);
    const serialized = JSON.stringify(findings);
    expect(serialized).not.toContain(body);
    expect(serialized).toContain("ghp_****");
  });

  it.each([
    ["AWS", fake("AKIA", 16, AWS_ALPHABET), "AKIA"],
    ["GitHub à portée fine", fake("github_pat_", 40, GITHUB_ALPHABET), "github_pat_"],
    ["GitLab", fake("glpat-", 30, "abcXYZ019_-"), "glpat-"],
    ["GitLab, corps lu comme une emphase", `glpat-${"abc-_def_-".repeat(3)}`, "glpat-"],
    ["npm", fake("npm_", 36, GITHUB_ALPHABET), "npm_"],
    ["Anthropic", fake("sk-ant-", 60, "abcdef012345-_XYZ"), "sk-ant-"],
    ["Slack", fake("xoxb-", 24, "0123456789abcdXYZ-"), "xoxb-"],
  ])("%s dans un import mort", (_cas, value, prefix) => {
    const findings = lint({
      files: [{ path: "CLAUDE.md", content: `@${value}\n` }],
      exists: () => false,
    });
    const deadImport = findings.find((finding) => finding.ruleId === "dead-import");
    expect(deadImport?.message).toBe(
      `Import mort : « @${prefix}**** » ne mène à aucun fichier (${prefix}****).`,
    );
  });

  it.each([
    ["GitLab", "glpat-", fake("", 10, "abcXYZ019")],
    ["Anthropic", "sk-ant-", fake("", 39, "abcXYZ019")],
  ])("%s : un jeton coupé par la fin d'une emphase", (_cas, prefix, head) => {
    const tail = fake("", 40, "defUVW345");
    for (const [open, dir] of [
      ["_", ""],
      ["voir _", "docs/"],
    ]) {
      const findings = lint({
        files: [{ path: "sub/CLAUDE.md", content: `${open}@${dir}${prefix}${head}_-${tail}\n` }],
        exists: () => false,
      });
      expect(findings.map((finding) => finding.ruleId)).toEqual(["dead-import", "secret"]);
      expect(findings[0]?.message).toBe(
        `Import mort : « @${dir}${prefix}**** » ne mène à aucun fichier (sub/${dir}${prefix}****).`,
      );
    }
  });

  it("un `%0A` décodé ne coupe pas la ligne du constat", () => {
    const findings = lint({
      files: [{ path: "CLAUDE.md", content: `@docs%0A${token}.md\n` }],
      exists: () => false,
    });
    expect(findings[0]?.message).toContain("docs\uFFFDghp_****.md");
    expect(findings[0]?.message).not.toContain("\n");
  });

  it("un jeton dans le nom d'un dossier : masqué dans le chemin, ordre inchangé", () => {
    const other = `ghp_${"0".repeat(36)}`;
    const findings = lint({
      files: [token, other].map((dir) => ({
        path: `${dir}/CLAUDE.md`,
        content: `@${dir[4]}.md\n`,
      })),
      exists: () => false,
    });
    const serialized = JSON.stringify(findings);
    expect(serialized).not.toContain(body);
    expect(serialized).not.toContain(other);
    expect(findings.map((finding) => finding.path)).toEqual([
      "ghp_****/CLAUDE.md",
      "ghp_****/CLAUDE.md",
    ]);
    // Trié d'après les vrais chemins : le dossier en `0` passe avant l'autre.
    expect(findings[0]?.message).toContain("@0.md");
  });
});
