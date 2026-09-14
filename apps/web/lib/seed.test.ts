import { describe, expect, it } from "vitest";
import { invalidSeedLabel } from "./labels";
import { MAX_SEED, parseSeed } from "./seed";

const INVALID = { kind: "invalid", reproSeed: null };

describe("parseSeed", () => {
  it("reads a blank field as a random seed", () => {
    expect(parseSeed("")).toEqual({ kind: "random" });
    expect(parseSeed("   \t\n")).toEqual({ kind: "random" });
  });

  it("accepts whole numbers across the engine's unsigned 32-bit range", () => {
    expect(parseSeed("0")).toEqual({ kind: "seed", seed: 0 });
    expect(parseSeed("1")).toEqual({ kind: "seed", seed: 1 });
    expect(parseSeed("8008")).toEqual({ kind: "seed", seed: 8008 });
    expect(parseSeed("4294967295")).toEqual({ kind: "seed", seed: MAX_SEED });
    expect(MAX_SEED >>> 0).toBe(MAX_SEED);
  });

  it("trims surrounding whitespace", () => {
    expect(parseSeed("  42 ")).toEqual({ kind: "seed", seed: 42 });
    expect(parseSeed("\t42\n")).toEqual({ kind: "seed", seed: 42 });
  });

  it("reads leading zeros as the same number", () => {
    expect(parseSeed("007")).toEqual({ kind: "seed", seed: 7 });
    expect(parseSeed("000")).toEqual({ kind: "seed", seed: 0 });
    expect(parseSeed("0000000000004294967295")).toEqual({ kind: "seed", seed: MAX_SEED });
    expect(parseSeed("0000000000004294967296")).toEqual(INVALID);
  });

  it("rejects the inputs that used to alias another seed", () => {
    expect(parseSeed("12.7")).toEqual(INVALID); // played as 12
    expect(parseSeed("abc")).toEqual(INVALID); // played as 1
    expect(parseSeed("4294967296")).toEqual(INVALID); // 2^32, played as 0
    expect(parseSeed("2^32")).toEqual(INVALID);
  });

  it("rejects negative numbers", () => {
    expect(parseSeed("-1")).toEqual(INVALID);
    expect(parseSeed("-0")).toEqual(INVALID);
  });

  it("rejects huge numbers", () => {
    expect(parseSeed("99999999999")).toEqual(INVALID);
    expect(parseSeed("123456789012345678901234567890")).toEqual(INVALID);
  });

  it("rejects anything that isn't bare decimal digits", () => {
    for (const text of ["12.0", "1e3", "+5", "0x10", "1 2", "1,000", "Infinity", "NaN", "１２"]) {
      expect(parseSeed(text), text).toEqual(INVALID);
    }
  });

  it("rejects a pasted game-over string, but picks out its seed", () => {
    expect(parseSeed("seed=8008 you=corp vs ai=easy corp=30035 runner=30001")).toEqual({ kind: "invalid", reproSeed: 8008 });
    expect(parseSeed(" seed=8008 ")).toEqual({ kind: "invalid", reproSeed: 8008 });
    expect(parseSeed("seed=4294967296 you=corp")).toEqual(INVALID);
    expect(parseSeed("seed=12.7 you=corp")).toEqual(INVALID);
  });
});

describe("invalidSeedLabel", () => {
  it("gives the range", () => {
    expect(invalidSeedLabel(MAX_SEED, null)).toBe("Seed must be a whole number from 0 to 4294967295.");
  });

  it("points a pasted game-over string at its seed", () => {
    expect(invalidSeedLabel(MAX_SEED, 8008)).toBe("Enter just the seed, 8008, then pick the side, difficulty and identities that string names.");
  });
});
