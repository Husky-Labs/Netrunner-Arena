import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

describe("30056 Predictive Planogram", () => {
  it("gains 3 credits when the Runner is untagged", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30056");
    const creditsBefore = state.corp.credits;
    const hqBefore = state.corp.hq.length;
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(creditsBefore + 3); // free to play (cost 0)
    expect(result.state.corp.hq.length).toBe(hqBefore - 1); // no cards drawn
  });

  it("gains 3 credits AND draws 3 cards when the Runner is tagged", () => {
    const base = newGame(testSetup());
    const tagged = { ...base, runner: { ...base.runner, tags: 1 } };
    const { state, cardId } = putInHand(tagged, "corp", "30056");
    const creditsBefore = state.corp.credits;
    const hqBefore = state.corp.hq.length;
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(creditsBefore + 3);
    expect(result.state.corp.hq.length).toBe(hqBefore - 1 + 3);
  });
});
