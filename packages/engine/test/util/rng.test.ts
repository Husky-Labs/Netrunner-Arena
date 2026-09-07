import { describe, expect, it } from "vitest";
import { nextRandom, seedRng, shuffle } from "../../src/util/rng.js";

describe("seeded RNG (spec §3.4)", () => {
  it("is deterministic: same seed produces the same sequence", () => {
    const a = seedRng(123);
    const b = seedRng(123);
    const seqA = [];
    const seqB = [];
    let sa = a;
    let sb = b;
    for (let i = 0; i < 10; i++) {
      const da = nextRandom(sa);
      const db = nextRandom(sb);
      seqA.push(da.value);
      seqB.push(db.value);
      sa = da.state;
      sb = db.state;
    }
    expect(seqA).toEqual(seqB);
  });

  it("different seeds diverge", () => {
    const d1 = nextRandom(seedRng(1));
    const d2 = nextRandom(seedRng(2));
    expect(d1.value).not.toBe(d2.value);
  });

  it("shuffle is deterministic given the same state and produces a permutation", () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = shuffle(items, seedRng(99));
    const b = shuffle(items, seedRng(99));
    expect(a.result).toEqual(b.result);
    expect([...a.result].sort()).toEqual(items);
  });

  it("never calls Math.random", () => {
    const original = Math.random;
    let called = false;
    Math.random = () => {
      called = true;
      return original();
    };
    try {
      shuffle([1, 2, 3, 4, 5], seedRng(1));
    } finally {
      Math.random = original;
    }
    expect(called).toBe(false);
  });
});
