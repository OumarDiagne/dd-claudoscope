/**
 * Invariant 5 (lecture seule), gate 5 : l'analyse ne crée, ne modifie ni ne supprime rien dans le
 * dépôt analysé. On compare l'arborescence complète (noms, tailles, dates de modification,
 * empreintes du contenu) avant et après `run`, avec et sans constats, texte et JSON.
 */
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EXIT_FINDINGS, EXIT_OK, run } from "../src/main.js";
import { capture } from "./helpers.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claudoscope-readonly-"));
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

/** Une ligne par entrée, triée : chemin, type, taille, date de modification, empreinte. */
function snapshotTree(dir: string, prefix = ""): string[] {
  const lines: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const name = `${prefix}${entry.name}`;
    const stat = statSync(path);
    if (entry.isDirectory()) {
      lines.push(`${name}/ dossier ${stat.mtimeMs}`);
      lines.push(...snapshotTree(path, `${name}/`));
    } else {
      const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
      lines.push(`${name} fichier ${stat.size} ${stat.mtimeMs} ${hash}`);
    }
  }
  return lines.sort();
}

/** Un dépôt avec des constats, des dossiers ignorés et un fichier qui n'est pas un CLAUDE.md. */
function writeFautive(): void {
  write({
    "CLAUDE.md": "# Projet\n\nVoir @absent.md et [lien](absent.md).\n",
    "sub/CLAUDE.md": "@../absent.md\r\n",
    ".claude/CLAUDE.md": "@../absent.md\n",
    "docs/guide.md": "Un guide.\n",
    "node_modules/paquet/CLAUDE.md": "@absent.md\n",
    ".git/CLAUDE.md": "@absent.md\n",
  });
}

describe("lecture seule", () => {
  it("garde l'arborescence intacte après une analyse avec constats (texte)", () => {
    writeFautive();
    const before = snapshotTree(root);
    const io = capture();
    expect(run([root], io)).toBe(EXIT_FINDINGS);
    expect(snapshotTree(root)).toEqual(before);
  });

  it("garde l'arborescence intacte après une analyse avec constats (JSON, --fail-on warn)", () => {
    writeFautive();
    const before = snapshotTree(root);
    const io = capture();
    expect(run([root, "--format", "json", "--fail-on", "warn", "--max-lines", "1"], io)).toBe(
      EXIT_FINDINGS,
    );
    expect(snapshotTree(root)).toEqual(before);
  });

  it("garde l'arborescence intacte après une analyse sans constat", () => {
    write({
      "CLAUDE.md": "# Projet\n\nVoir @docs/guide.md pour la suite.\n",
      "docs/guide.md": "Un guide.\n",
    });
    const before = snapshotTree(root);
    const io = capture();
    expect(run([root, "--fail-on", "warn"], io)).toBe(EXIT_OK);
    expect(snapshotTree(root)).toEqual(before);
  });

  it("garde l'arborescence intacte quand l'analyse échoue (code 2)", () => {
    writeFautive();
    const before = snapshotTree(root);
    const io = capture();
    run([root, "--max-lines", "0"], io);
    expect(io.err).not.toBe("");
    expect(snapshotTree(root)).toEqual(before);
  });

  it("la comparaison détecte bien une modification (le test n'est pas vide)", () => {
    writeFautive();
    const before = snapshotTree(root);
    write({ "CLAUDE.md": "# Projet modifié\n" });
    expect(snapshotTree(root)).not.toEqual(before);
    const afterAdd = snapshotTree(root);
    write({ "nouveau.md": "" });
    expect(snapshotTree(root)).not.toEqual(afterAdd);
  });
});
