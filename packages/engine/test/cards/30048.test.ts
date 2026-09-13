import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { view } from "../../src/state/view.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

describe("30048 Hansei Review", () => {
  it("gains 10 credits and trashes a card from HQ when HQ is non-empty", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 10 } };
    const { state, cardId } = putInHand(rich, "corp", "30048");
    const hqBefore = state.corp.hq.length;
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(state.corp.credits - 5 + 10);
    // The card itself leaves HQ to be played, and 1 more is trashed from HQ.
    expect(result.state.corp.hq.length).toBe(hqBefore - 1 - 1);
  });

  it("trashes another card facedown, never itself, so the Runner doesn't see it", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 10, hq: [] } };
    const agenda = putInHand(rich, "corp", "30044"); // Longevity Serum
    const { state, cardId } = putInHand(agenda.state, "corp", "30048");
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.archivesFaceDown).toEqual([agenda.cardId]);
    expect(result.state.corp.archivesFaceUp).toContain(cardId);
    expect(view(result.state, "runner").cards[agenda.cardId]!.code).toBeNull();
  });

  it("is a safe no-op (no duplicate zone entry) when it's the only card in HQ", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 10, hq: [] } };
    const { state, cardId } = putInHand(rich, "corp", "30048");
    expect(state.corp.hq.length).toBe(1); // only the card itself
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(state.corp.credits - 5 + 10);
    expect(result.state.corp.hq.length).toBe(0);
    expect(result.state.corp.archivesFaceUp.filter((id) => id === cardId).length).toBe(1);
  });
});
