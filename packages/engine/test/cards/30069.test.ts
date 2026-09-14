import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, installedId, putInHand, testSetup } from "../helpers/testGame.js";

describe("30069 Send a Message", () => {
  it("rezzes the unrezzed ice the Corp chooses at no cost when scored", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    const ice = putInHand(state, "corp", "30073"); // Tithe
    const installed = apply(ice.state, { type: "click-install", cardId: ice.cardId, destination: { newRemote: true } });
    if (installed.error) throw new Error(installed.error.message);
    const iceId = installedId(installed);

    const { state: prepared, cardId } = installAndPrepareToScore(installed.state, "30069");
    const creditsBefore = prepared.corp.credits;
    const scored = apply(prepared, { type: "score", cardId });
    expect(scored.error).toBeUndefined();
    expect((scored.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual([iceId, "done"]);

    const result = apply(scored.state, { type: "resolve-prompt", optionId: iceId });
    expect(result.state.cards[iceId]!.rezzed).toBe(true);
    expect(result.state.corp.credits).toBe(creditsBefore); // ignoring all costs
  });

  it("doesn't ask if nothing is unrezzed", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30069");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull();
  });
});
