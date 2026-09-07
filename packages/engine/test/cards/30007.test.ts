import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30007 Fermenter", () => {
  it("places 1 virus counter on install", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30007");
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.counters.virus).toBe(1);
  });

  it("click+trash: gains 2 credits per hosted virus counter", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30007");
    let s = apply(state, { type: "click-install", cardId }).state;
    // Force extra counters to make the payout easy to check.
    s = { ...s, cards: { ...s.cards, [cardId]: { ...s.cards[cardId]!, counters: { ...s.cards[cardId]!.counters, virus: 3 } } } };
    const creditsBefore = s.runner.credits;
    const result = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(creditsBefore + 6);
    expect(result.state.runner.rig.programs).not.toContain(cardId);
    expect(result.state.runner.heap).toContain(cardId);
  });

  it("cannot use the ability a second time once trashed", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30007");
    let s = apply(state, { type: "click-install", cardId }).state;
    s = apply(s, { type: "use-ability", cardId, abilityIndex: 0 }).state;
    const result = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(result.error).toBeDefined();
  });
});
