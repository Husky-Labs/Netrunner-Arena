import { describe, expect, it } from "vitest";
import { ENGINE_PACKAGE_PLACEHOLDER } from "../src/index.js";

describe("engine package scaffold", () => {
  it("builds", () => {
    expect(ENGINE_PACKAGE_PLACEHOLDER).toBe(true);
  });
});
