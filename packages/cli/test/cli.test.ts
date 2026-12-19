import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXIT_OK, EXIT_USAGE, type Io, run } from "../src/main.js";
import { VERSION } from "../src/version.js";

function capture(): Io & { out: string; err: string } {
  const io = {
    out: "",
    err: "",
    stdout(text: string) {
      io.out += text;
    },
    stderr(text: string) {
      io.err += text;
    },
  };
  return io;
}

describe("cli : santé", () => {
  it("--version affiche la version et renvoie 0", () => {
    const io = capture();
    expect(run(["--version"], io)).toBe(EXIT_OK);
    expect(io.out).toBe(`${VERSION}\n`);
  });

  it("--help renvoie 0", () => {
    const io = capture();
    expect(run(["--help"], io)).toBe(EXIT_OK);
    expect(io.out).toContain("Usage");
  });

  it("une option inconnue renvoie 2", () => {
    const io = capture();
    expect(run(["--inconnu"], io)).toBe(EXIT_USAGE);
    expect(io.err).not.toBe("");
  });

  it("une exception interne renvoie 2, jamais 1", () => {
    const io = capture();
    io.stdout = () => {
      throw new Error("panne simulée");
    };
    expect(run(["--version"], io)).toBe(EXIT_USAGE);
    expect(io.err).toContain("panne simulée");
  });

  it("VERSION correspond à package.json", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
      version: string;
    };
    expect(VERSION).toBe(pkg.version);
  });
});
