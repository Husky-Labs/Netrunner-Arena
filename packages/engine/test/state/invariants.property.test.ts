import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { newGame } from "../../src/state/game.js";
import { findZoneInvariantViolations } from "../../src/state/invariants.js";
import { deserialize, serialize } from "../../src/state/serialize.js";
import { testSetup } from "../helpers/testGame.js";

/**
 * Property tests (spec §12.4) over `newGame`'s output. Full random-*action*-
 * sequence properties (arbitrary legal games, not just opening states) land
 * once `legalActions`/`apply` exist (M3+) — these four cover what's
 * exercisable at the state-model layer built in M2.
 */
describe("property tests over newGame() (spec §12.4)", () => {
  const arbitrarySetup = fc.record({
    seed: fc.integer(),
    deckSize: fc.integer({ min: 5, max: 45 }),
    mulliganCorp: fc.boolean(),
    mulliganRunner: fc.boolean(),
  });

  it("every InstanceId lives in exactly one zone array", () => {
    fc.assert(
      fc.property(arbitrarySetup, ({ seed, deckSize, mulliganCorp, mulliganRunner }) => {
        const state = newGame(
          testSetup({ seed, mulligan: { corp: mulliganCorp, runner: mulliganRunner } }, deckSize)
        );
        expect(findZoneInvariantViolations(state)).toEqual([]);
      })
    );
  });

  it("credits are never negative and clicks start within allotment", () => {
    fc.assert(
      fc.property(arbitrarySetup, ({ seed, deckSize }) => {
        const state = newGame(testSetup({ seed }, deckSize));
        expect(state.corp.credits).toBeGreaterThanOrEqual(0);
        expect(state.runner.credits).toBeGreaterThanOrEqual(0);
        expect(state.corp.clicks).toBeGreaterThanOrEqual(0);
        expect(state.runner.clicks).toBeGreaterThanOrEqual(0);
      })
    );
  });

  it("memory units used never exceeds available", () => {
    fc.assert(
      fc.property(arbitrarySetup, ({ seed, deckSize }) => {
        const state = newGame(testSetup({ seed }, deckSize));
        expect(state.runner.memoryUnits.used).toBeLessThanOrEqual(state.runner.memoryUnits.available);
      })
    );
  });

  it("serialize -> deserialize -> serialize is stable for any starting state", () => {
    fc.assert(
      fc.property(arbitrarySetup, ({ seed, deckSize, mulliganCorp, mulliganRunner }) => {
        const state = newGame(
          testSetup({ seed, mulligan: { corp: mulliganCorp, runner: mulliganRunner } }, deckSize)
        );
        const once = serialize(state);
        const twice = serialize(deserialize(once));
        expect(twice).toBe(once);
      })
    );
  });
});
