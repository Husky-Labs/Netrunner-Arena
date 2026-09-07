import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30027 Telework Contract", () => {
  it("loads 9 credits on install", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30027");
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.counters.credit).toBe(9);
  });

  it("click: takes 3 credits, usable only once per turn, trashed once empty", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30027");
    let s = apply(state, { type: "click-install", cardId }).state;
    s = { ...s, runner: { ...s.runner, clicks: 10 } };

    const first = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(first.error).toBeUndefined();
    expect(first.state.cards[cardId]!.counters.credit).toBe(6);

    const second = apply(first.state, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(second.error).toBeDefined(); // once per turn

    s = first.state;
    s = { ...s, cards: { ...s.cards, [cardId]: { ...s.cards[cardId]!, counters: { ...s.cards[cardId]!.counters, credit: 3 } } } };
    // Clear the once-per-turn flag to simulate a fresh turn, then take the last 3.
    s = { ...s, cards: { ...s.cards, [cardId]: { ...s.cards[cardId]!, flags: {} } } };
    const final = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(final.error).toBeUndefined();
    expect(final.state.runner.heap).toContain(cardId);
  });
});
