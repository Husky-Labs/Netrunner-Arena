import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

describe("30075 Hedge Fund", () => {
  it("gains 9 credits and trashes itself face-up to Archives", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30075");
    const before = state.corp.credits;
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(before - 5 + 9);
    expect(result.state.corp.archivesFaceUp).toContain(cardId);
  });

  it("cannot be played without 5 credits to pay its cost", () => {
    const base = newGame(testSetup());
    const poor = { ...base, corp: { ...base.corp, credits: 4 } };
    const { state, cardId } = putInHand(poor, "corp", "30075");
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeDefined();
  });
});
