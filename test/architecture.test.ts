/**
 * Invariants d'architecture vérifiés par `pnpm test` (design doc §5).
 * Ils ne dépendent ni de Biome ni du `types: []` de core, qu'une dépendance
 * `@types/node` ajoutée par erreur suffirait à neutraliser.
 */
import { readdirSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = new URL("..", import.meta.url);
const coreSrc = fileURLToPath(new URL("packages/core/src/", root));

interface Manifest {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
}

function readManifest(pkg: "core" | "cli"): Manifest {
  return JSON.parse(
    readFileSync(new URL(`packages/${pkg}/package.json`, root), "utf8"),
  ) as Manifest;
}

/** Sources TypeScript de `dir`, en chemins relatifs avec des `/`, triées. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts"))
    .map((file) => file.replaceAll("\\", "/"))
    .sort();
}

/** Spécificateurs des imports statiques, dynamiques, `export … from` et `require`. */
function specifiers(source: string): string[] {
  const pattern = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"']+)["']/g;
  return [...source.matchAll(pattern)].map((match) => match[1] ?? "");
}

const cli = readManifest("cli");
const core = readManifest("core");
const files = sourceFiles(coreSrc);

describe("architecture", () => {
  it("trouve les sources de core", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("core n'importe aucun module intégré de Node : %s", (file) => {
    const builtins = specifiers(readFileSync(join(coreSrc, file), "utf8")).filter(
      (spec) => spec.startsWith("node:") || isBuiltin(spec),
    );
    expect(builtins).toEqual([]);
  });

  it.each(files)("core n'utilise ni process ni Buffer : %s", (file) => {
    const source = readFileSync(join(coreSrc, file), "utf8");
    expect(source).not.toMatch(/\b(?:process|Buffer)\s*\./);
  });

  it.each(files)("core n'importe jamais le CLI : %s", (file) => {
    expect(specifiers(readFileSync(join(coreSrc, file), "utf8"))).not.toContain(cli.name);
  });

  it("core ne dépend pas du CLI", () => {
    expect(Object.keys(core.dependencies ?? {})).not.toContain(cli.name);
  });

  it("core et le CLI partagent la même version", () => {
    expect(cli.version).toBe(core.version);
  });
});
