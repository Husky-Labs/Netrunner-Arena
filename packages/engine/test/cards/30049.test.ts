import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, putInHand, testSetup } from "../helpers/testGame.js";

describe("30049 Neurospike", () => {
  it("deals net damage equal to the agenda points scored so far this turn", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    const agenda = installAndPrepareToScore(state, "30067"); // Offworld Office, 2 AP
    state = apply(agenda.state, { type: "score", cardId: agenda.cardId }).state;
    expect(state.corp.agendaPointsScoredThisTurn).toBe(2);

    const withCard = putInHand(state, "corp", "30049");
    const gripBefore = withCard.state.runner.grip.length;
    const played = apply(withCard.state, { type: "play", cardId: withCard.cardId });
    expect(played.error).toBeUndefined();
    expect(played.state.runner.grip.length).toBe(gripBefore - 2);
  });

  it("deals zero damage if no agenda has been scored this turn", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    const withCard = putInHand(state, "corp", "30049");
    const gripBefore = withCard.state.runner.grip.length;
    const played = apply(withCard.state, { type: "play", cardId: withCard.cardId });
    expect(played.error).toBeUndefined();
    expect(played.state.runner.grip.length).toBe(gripBefore);
  });
});
