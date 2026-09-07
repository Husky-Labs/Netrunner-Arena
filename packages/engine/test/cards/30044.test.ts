import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, testSetup } from "../helpers/testGame.js";

describe("30044 Longevity Serum", () => {
  it("shuffles up to 3 Archives cards into R&D when scored, without trashing anything from HQ", () => {
    let state = newGame(testSetup());
    // Move a few cards into Archives so there's something to shuffle back.
    const archivesFaceUp = state.corp.rd.slice(0, 3);
    state = {
      ...state,
      corp: { ...state.corp, rd: state.corp.rd.slice(3), archivesFaceUp },
      cards: Object.fromEntries(
        Object.entries(state.cards).map(([id, card]) =>
          archivesFaceUp.includes(id as never) ? [id, { ...card, zone: { kind: "archives", faceup: true } }] : [id, card]
        )
      ),
    };
    const hqBefore = state.corp.hq.length;
    const rdBefore = state.corp.rd.length;

    const { state: prepared, cardId } = installAndPrepareToScore(state, "30044");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.hq.length).toBe(hqBefore); // nothing trashed from HQ
    expect(result.state.corp.archivesFaceUp.length + result.state.corp.archivesFaceDown.length).toBe(0);
    expect(result.state.corp.rd.length).toBe(rdBefore + 3);
  });
});
