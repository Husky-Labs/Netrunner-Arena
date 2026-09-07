import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, testSetup } from "../helpers/testGame.js";

describe("30067 Offworld Office", () => {
  it("gains 7 credits and 2 agenda points when scored", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30067");
    const creditsBefore = prepared.corp.credits;
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(creditsBefore + 7);
    expect(result.state.corp.agendaPoints).toBe(2);
  });

  it("does not fire its own credit trigger for a different scored agenda", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30036"); // unrelated agenda
    const creditsBefore = prepared.corp.credits;
    const result = apply(prepared, { type: "score", cardId });
    // Only Luminal's own +3 clicks effect applies — no +7 credits from Offworld Office's script.
    expect(result.state.corp.credits).toBe(creditsBefore);
  });
});
