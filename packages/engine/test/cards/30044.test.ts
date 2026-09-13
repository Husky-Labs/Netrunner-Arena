import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import type { GameState } from "../../src/state/game.js";
import type { InstanceId } from "../../src/state/ids.js";
import { installAndPrepareToScore, testSetup } from "../helpers/testGame.js";

/** A fresh game with the top 3 cards of R&D moved into Archives, faceup. */
function withThreeInArchives(): GameState {
  const state = newGame(testSetup());
  const archivesFaceUp = state.corp.rd.slice(0, 3);
  return {
    ...state,
    corp: { ...state.corp, rd: state.corp.rd.slice(3), archivesFaceUp, archivesFaceDown: [] },
    cards: Object.fromEntries(
      Object.entries(state.cards).map(([id, card]) =>
        archivesFaceUp.includes(id as never) ? [id, { ...card, zone: { kind: "archives", faceup: true } }] : [id, card]
      )
    ),
  };
}

const optionIds = (s: GameState) => (s.pendingPrompt!.options as { id: string }[]).map((o) => o.id);

describe("30044 Longevity Serum", () => {
  it("trashes the HQ cards the Corp chooses, then shuffles up to 3 chosen Archives cards into R&D", () => {
    const state = withThreeInArchives();
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30044");
    const hqBefore = prepared.corp.hq.length;
    const rdBefore = prepared.corp.rd.length;

    let s = apply(prepared, { type: "score", cardId }).state;
    expect(s.pendingPrompt?.text).toBe("Longevity Serum: trash any number of cards from HQ");
    const trashed = optionIds(s)[0]! as InstanceId;
    s = apply(s, { type: "resolve-prompt", optionId: trashed }).state;
    expect(s.corp.archivesFaceDown).toContain(trashed);
    s = apply(s, { type: "resolve-prompt", optionId: "done" }).state;

    expect(s.pendingPrompt?.text).toBe("Longevity Serum: shuffle up to 3 cards from Archives into R&D");
    expect(optionIds(s)).toContain(trashed); // just-trashed cards can go back too
    for (let i = 0; i < 3; i++) s = apply(s, { type: "resolve-prompt", optionId: optionIds(s)[0]! }).state;

    expect(s.pendingPrompt).toBeNull();
    expect(s.corp.hq.length).toBe(hqBefore - 1);
    expect(s.corp.rd.length).toBe(rdBefore + 3);
    expect(s.corp.archivesFaceUp.length + s.corp.archivesFaceDown.length).toBe(1);
  });

  it("can trash nothing and shuffle nothing back", () => {
    const state = withThreeInArchives();
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30044");
    let s = apply(prepared, { type: "score", cardId }).state;
    s = apply(s, { type: "resolve-prompt", optionId: "done" }).state;
    s = apply(s, { type: "resolve-prompt", optionId: "done" }).state;
    expect(s.pendingPrompt).toBeNull();
    expect(s.corp.hq.length).toBe(prepared.corp.hq.length);
    expect(s.corp.archivesFaceUp.length).toBe(3);
  });
});
