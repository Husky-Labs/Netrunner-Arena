import { asCardCode } from "@netrunner/data";
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getCardScript } from "../../src/cards/registry.js";

describe("card registry", () => {
  it("registers every card script file under its code", () => {
    const files = readdirSync(new URL("../../src/cards/", import.meta.url)).filter((f) => /^\d{5}-.*\.ts$/.test(f));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const code = file.slice(0, 5);
      expect(getCardScript(asCardCode(code)), file).toBeDefined();
    }
  });
});
