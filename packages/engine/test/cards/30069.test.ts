import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, putInHand, testSetup } from "../helpers/testGame.js";

describe("30069 Send a Message", () => {
  it("rezzes an unrezzed installed ice at no cost when scored", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    const ice = putInHand(state, "corp", "30073"); // Tithe
    const installed = apply(ice.state, { type: "click-install", cardId: ice.cardId, destination: { newRemote: true } });
    if (installed.error) throw new Error(installed.error.message);

    const { state: prepared, cardId } = installAndPrepareToScore(installed.state, "30069");
    const creditsBefore = prepared.corp.credits;
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[ice.cardId]!.rezzed).toBe(true);
    expect(result.state.corp.credits).toBe(creditsBefore); // ignoring all costs
  });

  it("no-ops if nothing is unrezzed", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30069");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
  });
});
