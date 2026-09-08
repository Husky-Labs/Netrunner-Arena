import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, testSetup } from "../helpers/testGame.js";

describe("30036 Luminal Transubstantiation", () => {
  it("gains 3 clicks when scored (net +2 after the 1-click cost of scoring)", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30036");
    const clicksBefore = prepared.corp.clicks;
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.clicks).toBe(clicksBefore - 1 + 3);
  });

  it("adds its 2 agenda points to the score area", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30036");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.state.corp.agendaPoints).toBe(2);
    expect(result.state.corp.scoreArea).toContain(cardId);
  });

  it("prevents scoring any further agenda for the remainder of the turn", () => {
    const state = newGame(testSetup());
    const rich = { ...state, corp: { ...state.corp, credits: 20 } };
    const first = installAndPrepareToScore(rich, "30036");
    const afterFirstScore = apply(first.state, { type: "score", cardId: first.cardId });
    expect(afterFirstScore.state.corp.cannotScoreThisTurn).toBe(true);

    const second = installAndPrepareToScore(afterFirstScore.state, "30067"); // Offworld Office
    const attempt = apply(second.state, { type: "score", cardId: second.cardId });
    expect(attempt.error).toBeDefined();
    expect(attempt.state.corp.agendaPoints).toBe(2); // unchanged — only Luminal's own 2 AP scored
  });

  it("resets the lock at the start of the Corp's next turn", () => {
    const state = newGame(testSetup());
    const rich = { ...state, corp: { ...state.corp, credits: 20 } };
    const first = installAndPrepareToScore(rich, "30036");
    let s = apply(first.state, { type: "score", cardId: first.cardId }).state;
    expect(s.corp.cannotScoreThisTurn).toBe(true);

    // Click through the rest of this Corp turn, all of the Runner's turn,
    // and into the start of the Corp's next turn.
    const startingTurnNumber = s.turn.turnNumber;
    for (let i = 0; i < 40 && !(s.turn.turnNumber > startingTurnNumber + 1 && s.turn.activePlayer === "corp" && s.turn.phase === "corp-action"); i++) {
      if (s.pendingPrompt) {
        s = apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state;
        continue;
      }
      const side = s.turn.activePlayer;
      const result = apply(s, { type: "click-credit" });
      if (result.error) throw new Error(`stuck as ${side} in phase ${s.turn.phase}: ${result.error.message}`);
      s = result.state;
    }
    expect(s.turn.activePlayer).toBe("corp");
    expect(s.corp.cannotScoreThisTurn).toBe(false);
  });
});
