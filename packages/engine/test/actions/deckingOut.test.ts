import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame } from "../../src/state/game.js";
import { findZoneInvariantViolations } from "../../src/state/invariants.js";
import { testSetup } from "../helpers/testGame.js";

/**
 * M3 exit test (spec §13): two bots that only click for credits and draw
 * play until the Corp decks out (CR §1.7.2c) — zero illegal actions, because
 * every move comes straight from `legalActions`, and invariants hold
 * throughout. Runs 20 independent seeded games to rule out a seed-specific fluke.
 */
describe("M3 exit test: click-only bots play to a decking-out win", () => {
  function pickAction(state: ReturnType<typeof newGame>, side: "corp" | "runner") {
    const actions = legalActions(state, side);
    // Prefer draw (exhausts R&D fastest) so the game terminates quickly; both
    // draw and credit are always legal in an action phase, matching the
    // spec's "do nothing but click for credits and draw" bot description.
    return actions.find((a) => a.type === "click-draw") ?? actions.find((a) => a.type === "click-credit") ?? null;
  }

  it("terminates in a decking-out win with zero illegal actions and no invariant violations", () => {
    for (let seed = 0; seed < 20; seed++) {
      let state = newGame(testSetup({ seed }, 15));
      let iterations = 0;
      const maxIterations = 20_000;

      while (state.winner === null) {
        iterations++;
        expect(iterations).toBeLessThan(maxIterations);

        expect(findZoneInvariantViolations(state)).toEqual([]);
        expect(state.corp.credits).toBeGreaterThanOrEqual(0);
        expect(state.runner.credits).toBeGreaterThanOrEqual(0);

        if (state.pendingPrompt) {
          const actions = legalActions(state, state.pendingPrompt.player);
          expect(actions.length).toBeGreaterThan(0);
          const result = apply(state, actions[0]!);
          expect(result.error).toBeUndefined();
          state = result.state;
          continue;
        }

        const side = state.turn.activePlayer;
        const action = pickAction(state, side);
        // Bots only ever click for credit/draw; both are always legal in an
        // action phase, so this should never be null while the game runs.
        expect(action).not.toBeNull();
        const result = apply(state, action!);
        expect(result.error).toBeUndefined();
        state = result.state;
      }

      // A 15-card deck (minus the 5-card opening hand) empties via the
      // mandatory + voluntary draws long before the Runner could ever
      // accumulate 7 agenda points (they never install/play/run/score).
      expect(state.winner).toBe("runner");
    }
  });
});
