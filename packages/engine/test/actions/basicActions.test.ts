import { describe, expect, it } from "vitest";
import { newGame } from "../../src/state/game.js";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { moveCard } from "../../src/state/zones.js";
import { testSetup } from "../helpers/testGame.js";

describe("basic actions: click for credit / draw (CR §5.2.6-7)", () => {
  it("click-credit costs 1 click and gains 1 credit", () => {
    const state = newGame(testSetup());
    const result = apply(state, { type: "click-credit" });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(state.corp.credits + 1);
    expect(result.state.corp.clicks).toBe(state.corp.clicks - 1);
  });

  it("click-draw costs 1 click and draws 1 card", () => {
    const state = newGame(testSetup());
    const before = state.corp.hq.length;
    const result = apply(state, { type: "click-draw" });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.hq.length).toBe(before + 1);
    expect(result.state.corp.rd.length).toBe(state.corp.rd.length - 1);
  });

  it("legalActions only offers click-credit/click-draw to the active player", () => {
    const state = newGame(testSetup());
    expect(legalActions(state, "runner")).toEqual([]);
    const corpActions = legalActions(state, "corp");
    expect(corpActions).toContainEqual({ type: "click-credit" });
    expect(corpActions).toContainEqual({ type: "click-draw" });
  });

  /**
   * HQ starts at 6 cards here (5 dealt + the automatic mandatory draw), one
   * over the max hand size of 5 — so 3 clicks-for-credit (no draws) leaves
   * the Corp needing to discard before their turn can end (CR §5.5.4c).
   */
  function playOutClicksAndDiscard(state: ReturnType<typeof newGame>) {
    let s = state;
    for (let i = 0; i < 3; i++) s = apply(s, { type: "click-credit" }).state;
    if (s.pendingPrompt) {
      const discardable = s.pendingPrompt.options[0] as string;
      s = apply(s, { type: "resolve-prompt", optionId: discardable }).state;
    }
    return s;
  }

  it("clicking for credit until clicks run out triggers the discard step, then the Runner's turn", () => {
    let state = newGame(testSetup());
    expect(state.turn.phase).toBe("corp-action");
    for (let i = 0; i < 3; i++) {
      const result = apply(state, { type: "click-credit" });
      expect(result.error).toBeUndefined();
      state = result.state;
    }
    expect(state.corp.hq.length).toBe(6);
    expect(state.pendingPrompt).not.toBeNull();
    expect(state.pendingPrompt).toMatchObject({ kind: "discard-to-hand-size", max: 1 });
    state = playOutClicksAndDiscard(newGame(testSetup()));
    expect(state.corp.hq.length).toBe(5);
    expect(state.turn.activePlayer).toBe("runner");
    expect(state.turn.phase).toBe("runner-action");
    expect(state.runner.clicks).toBe(4);
  });

  it("the discard prompt says how many cards are still owed, one discard per response", () => {
    const start = newGame(testSetup());
    let state = start.corp.rd.slice(0, 3).reduce((s, id) => moveCard(s, id, { kind: "hq" }), start);
    for (let i = 0; i < 3; i++) state = apply(state, { type: "click-credit" }).state;
    expect(state.corp.hq.length).toBe(9);
    expect(state.pendingPrompt).toMatchObject({ kind: "discard-to-hand-size", max: 4 });
    state = apply(state, { type: "resolve-prompt", optionId: state.corp.hq[0]! }).state;
    expect(state.pendingPrompt).toMatchObject({ kind: "discard-to-hand-size", max: 3 });
  });

  it("apply() itself rejects an action it can't afford, independent of legalActions", () => {
    const base = newGame(testSetup());
    const outOfClicks = { ...base, corp: { ...base.corp, clicks: 0 } };
    const result = apply(outOfClicks, { type: "click-credit" });
    expect(result.error).toBeDefined();
    expect(result.state).toBe(outOfClicks); // unchanged on error
  });

  it("a full round (Corp turn then Runner turn) returns to the Corp with turnNumber incremented by 2", () => {
    const initial = newGame(testSetup());
    const startTurn = initial.turn.turnNumber;
    let state = playOutClicksAndDiscard(initial);
    expect(state.turn.activePlayer).toBe("runner");
    for (let i = 0; i < 4; i++) state = apply(state, { type: "click-credit" }).state;
    expect(state.turn.activePlayer).toBe("corp");
    expect(state.turn.phase).toBe("corp-action");
    expect(state.corp.clicks).toBe(3);
    expect(state.turn.turnNumber).toBe(startTurn + 2);
  });
});
