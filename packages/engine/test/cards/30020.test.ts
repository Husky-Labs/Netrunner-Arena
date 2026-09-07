import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30020 Creative Commission", () => {
  it("gains 5 credits and loses an extra click when clicks remain after playing", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30020");
    expect(state.runner.clicks).toBe(4);
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(state.runner.credits - 1 + 5); // play cost 1, gain 5
    // 1 click paid to play, then 1 more lost by the effect: 4 - 1 - 1 = 2.
    expect(result.state.runner.clicks).toBe(2);
  });

  it("does not lose an extra click when it was the Runner's last one", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const spent = { ...base, runner: { ...base.runner, clicks: 1 } };
    const { state, cardId } = putInHand(spent, "runner", "30020");
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.clicks).toBe(0);
    expect(result.state.runner.credits).toBe(state.runner.credits - 1 + 5); // play cost 1, gain 5
  });
});
