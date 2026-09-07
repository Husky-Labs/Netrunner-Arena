import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { maxHandSize } from "../../src/state/player.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30031 T400 Memory Diamond", () => {
  it("grants +1 memory unit and +1 max hand size on install", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30031");
    const muBefore = state.runner.memoryUnits.available;
    const handBefore = maxHandSize(state.runner);
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.memoryUnits.available).toBe(muBefore + 1);
    expect(maxHandSize(result.state.runner)).toBe(handBefore + 1);
  });

  it("does not affect the Corp's hand size", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30031");
    const corpHandBefore = maxHandSize(state.corp);
    const result = apply(state, { type: "click-install", cardId });
    expect(maxHandSize(result.state.corp)).toBe(corpHandBefore);
  });
});
