import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30030 Sure Gamble", () => {
  it("gains 9 credits and trashes itself to the Heap", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30030");
    const before = state.runner.credits;
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(before - 5 + 9);
    expect(result.state.runner.heap).toContain(cardId);
  });

  it("cannot be played without 5 credits to pay its cost", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const poor = { ...base, runner: { ...base.runner, credits: 4 } };
    const { state, cardId } = putInHand(poor, "runner", "30030");
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeDefined();
  });
});
