import { describe, expect, it } from "vitest";
import { lint } from "../src/index.js";

describe("core : santé", () => {
  it("renvoie aucun constat quand il n'y a aucun fichier", () => {
    expect(lint({ files: [], exists: () => false })).toEqual([]);
  });
});
