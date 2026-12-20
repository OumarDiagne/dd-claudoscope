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

/**
 * Invariant 4 : ni réseau, ni exécution de code ou de commande. Modules Node qui permettent de
 * sortir de la machine ou de lancer du code, et appels globaux équivalents.
 */
const FORBIDDEN_MODULES = new Set([
  "child_process",
  "cluster",
  "dgram",
  "dns",
  "http",
  "http2",
  "https",
  "inspector",
  "net",
  "tls",
  "vm",
  "worker_threads",
]);
const FORBIDDEN_CALLS =
  /\b(?:fetch|eval)\s*\(|\bnew\s+(?:Function|WebSocket|XMLHttpRequest|EventSource|Worker)\b/;

/** Ce que `source` contient d'interdit par l'invariant 4 : modules (avec ou sans `node:`) et appels. */
function networkViolations(source: string): string[] {
  const modules = specifiers(source).filter((spec) =>
    FORBIDDEN_MODULES.has((spec.replace(/^node:/, "").split("/")[0] ?? "").trim()),
  );
  const calls = FORBIDDEN_CALLS.exec(source);
  return calls ? [...modules, calls[0]] : modules;
}

const cli = readManifest("cli");
const core = readManifest("core");
const files = sourceFiles(coreSrc);
const cliSrc = fileURLToPath(new URL("packages/cli/src/", root));
const cliFiles = sourceFiles(cliSrc);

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

describe("invariant 4 : ni réseau ni exécution de code", () => {
  it("trouve les sources du CLI", () => {
    expect(cliFiles.length).toBeGreaterThan(0);
  });

  it.each(files)("core : aucun module réseau, aucun appel dangereux : %s", (file) => {
    expect(networkViolations(readFileSync(join(coreSrc, file), "utf8"))).toEqual([]);
  });

  it.each(cliFiles)("CLI : aucun module réseau, aucun appel dangereux : %s", (file) => {
    expect(networkViolations(readFileSync(join(cliSrc, file), "utf8"))).toEqual([]);
  });

  it("les dépendances de production sont celles attendues", () => {
    expect(Object.keys(core.dependencies ?? {})).toEqual(["mdast-util-from-markdown"]);
    expect(Object.keys(cli.dependencies ?? {})).toEqual([core.name]);
  });

  it.each([
    ['import https from "node:https";', "node:https"],
    ['import { get } from "http";', "http"],
    ['const dns = await import("node:dns/promises");', "node:dns/promises"],
    ['import { exec } from "node:child_process";', "node:child_process"],
    ['const net = require("net");', "net"],
    ["const res = await fetch(url);", "fetch("],
    ["eval(code);", "eval("],
    ["const f = new Function(code);", "new Function"],
  ])("le détecteur repère : %s", (source, expected) => {
    expect(networkViolations(source)).toContain(expected);
  });

  it.each([
    'import { readFileSync } from "node:fs";',
    'import { parseArgs } from "node:util";',
    "// pas de fetch ici, ni de http : seulement du texte",
  ])("le détecteur laisse passer : %s", (source) => {
    expect(networkViolations(source)).toEqual([]);
  });
});
