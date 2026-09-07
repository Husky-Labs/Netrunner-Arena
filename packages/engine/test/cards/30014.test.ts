import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30014 Pennyshaver", () => {
  it("gains a credit counter after a successful run", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30014");
    let s = apply(state, { type: "click-install", cardId }).state;
    s = apply(s, { type: "run", serverId: "rd" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.run).toBeNull();
    expect(s.cards[cardId]!.counters.credit).toBe(1);
  });

  it("click: places 1 more, then takes all of it", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30014");
    let s = apply(state, { type: "click-install", cardId }).state;
    s = { ...s, cards: { ...s.cards, [cardId]: { ...s.cards[cardId]!, counters: { ...s.cards[cardId]!.counters, credit: 2 } } } };
    const creditsBefore = s.runner.credits;
    const result = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.counters.credit).toBe(0);
    expect(result.state.runner.credits).toBe(creditsBefore + 3); // 2 existing + 1 just placed
  });
});
