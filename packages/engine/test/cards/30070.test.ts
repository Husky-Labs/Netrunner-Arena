import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { maxHandSize } from "../../src/state/player.js";
import { installAndPrepareToScore, testSetup } from "../helpers/testGame.js";

describe("30070 Superconducting Hub", () => {
  it("draws 2 cards and permanently grants +2 max hand size when scored", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30070");
    const handBefore = prepared.corp.hq.length;
    const maxBefore = maxHandSize(prepared.corp);
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    // The agenda already left HQ when it was installed; scoring just draws 2.
    expect(result.state.corp.hq.length).toBe(handBefore + 2);
    expect(maxHandSize(result.state.corp)).toBe(maxBefore + 2);
  });

  it("only 1 agenda point despite the bonus (Superconducting Hub prints 1, not 2)", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30070");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.state.corp.agendaPoints).toBe(1);
  });
});
