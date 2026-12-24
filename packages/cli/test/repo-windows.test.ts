/**
 * Deux comportements de Windows, simulés pour être vérifiés sur tous les OS : un fichier ordinaire
 * que la lecture du dossier présente comme un lien, et un dossier parent dont l'accès est refusé.
 */
import { type Dirent, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { loadRepo } from "../src/repo.js";

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  return {
    ...fs,
    readdirSync: (dir: string, options: { withFileTypes: true }): Dirent[] =>
      fs.readdirSync(dir, options).map((entry) =>
        entry.name === "faux-lien.md"
          ? Object.assign(Object.create(entry), {
              isFile: () => false,
              isSymbolicLink: () => true,
            })
          : entry,
      ),
    realpathSync: () => {
      throw Object.assign(new Error("EPERM"), { code: "EPERM" });
    },
  };
});

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "claudoscope-windows-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

it("un fichier ordinaire présenté comme un lien existe", () => {
  writeFileSync(join(root, "faux-lien.md"), "");
  expect(loadRepo(root).exists("faux-lien.md")).toBe(true);
});

it("l'analyse aboutit même si le chemin réel de la racine est inaccessible", () => {
  writeFileSync(join(root, "a.md"), "");
  const { exists } = loadRepo(root);
  expect(exists("a.md")).toBe(true);
  expect(exists("absent.md")).toBe(false);
});
