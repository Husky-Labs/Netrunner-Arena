import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, testSetup } from "../helpers/testGame.js";

describe("30036 Luminal Transubstantiation", () => {
  it("gains 3 clicks when scored", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30036");
    const clicksBefore = prepared.corp.clicks;
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.clicks).toBe(clicksBefore + 3);
  });

  it("adds its 2 agenda points to the score area", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30036");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.state.corp.agendaPoints).toBe(2);
    expect(result.state.corp.scoreArea).toContain(cardId);
  });
});
