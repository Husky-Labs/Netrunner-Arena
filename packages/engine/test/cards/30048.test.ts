import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { view } from "../../src/state/view.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

describe("30048 Hansei Review", () => {
  it("gains 10 credits and trashes the HQ card the Corp chooses", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 10 } };
    const { state, cardId } = putInHand(rich, "corp", "30048");
    const hqBefore = state.corp.hq.length;
    const played = apply(state, { type: "play", cardId });
    expect(played.error).toBeUndefined();
    expect(played.state.corp.credits).toBe(state.corp.credits - 5 + 10);
    expect(played.state.pendingPrompt?.kind).toBe("choose-card");

    const pick = (played.state.pendingPrompt!.options as { id: string }[])[0]!.id;
    const result = apply(played.state, { type: "resolve-prompt", optionId: pick });
    expect(result.error).toBeUndefined();
    // The card itself leaves HQ to be played, and 1 more is trashed from HQ.
    expect(result.state.corp.hq.length).toBe(hqBefore - 1 - 1);
  });

  it("trashes the chosen card facedown and never offers itself, so the Runner doesn't see what it was", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 10, hq: [] } };
    const agenda = putInHand(rich, "corp", "30044"); // Longevity Serum
    const { state, cardId } = putInHand(agenda.state, "corp", "30048");
    const played = apply(state, { type: "play", cardId }).state;
    expect((played.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual([agenda.cardId]);
    // The Runner sees that the Corp is choosing, but not what from.
    expect((view(played, "runner").pendingPrompt!.options as { label: string }[])[0]!.label).toBe("a card");

    const result = apply(played, { type: "resolve-prompt", optionId: agenda.cardId });
    expect(result.state.corp.archivesFaceDown).toEqual([agenda.cardId]);
    expect(result.state.corp.archivesFaceUp).toContain(cardId);
    // Facedown in Archives, it's a place in the pile to the Runner, not a card with an id.
    const runnerView = view(result.state, "runner");
    expect(runnerView.cards[agenda.cardId]).toBeUndefined();
    expect(runnerView.corp.archivesFaceDown.map((id) => runnerView.cards[id]!.code)).toEqual([null]);
  });

  it("is a safe no-op (no duplicate zone entry) when it's the only card in HQ", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 10, hq: [] } };
    const { state, cardId } = putInHand(rich, "corp", "30048");
    expect(state.corp.hq.length).toBe(1); // only the card itself
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull();
    expect(result.state.corp.credits).toBe(state.corp.credits - 5 + 10);
    expect(result.state.corp.hq.length).toBe(0);
    expect(result.state.corp.archivesFaceUp.filter((id) => id === cardId).length).toBe(1);
  });
});
