import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

describe("30064 Government Subsidy", () => {
  it("gains 15 credits, paying its cost of 10", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 10 } };
    const { state, cardId } = putInHand(rich, "corp", "30064");
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(state.corp.credits - 10 + 15);
  });

  it("cannot be played without 10 credits", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30064"); // starts with only 5
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeDefined();
  });
});
