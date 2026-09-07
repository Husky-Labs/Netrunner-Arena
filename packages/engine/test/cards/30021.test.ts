import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30021 VRcation", () => {
  it("draws 4 cards and loses an extra click when clicks remain after playing", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30021");
    const gripBefore = state.runner.grip.length;
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    // The card itself leaves the grip to the heap, but 4 are drawn: net +3.
    expect(result.state.runner.grip.length).toBe(gripBefore - 1 + 4);
    expect(result.state.runner.clicks).toBe(2);
  });

  it("does not lose an extra click when it was the Runner's last one", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const spent = { ...base, runner: { ...base.runner, clicks: 1 } };
    const { state, cardId } = putInHand(spent, "runner", "30021");
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.clicks).toBe(0);
  });
});
