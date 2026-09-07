import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function install() {
  const base = fastForwardToRunnerTurn(newGame(testSetup()));
  const { state, cardId } = putInHand(base, "runner", "30024");
  const installed = apply(state, { type: "click-install", cardId });
  if (installed.error) throw new Error(installed.error.message);
  return { state: installed.state, cardId };
}

describe("30024 Conduit", () => {
  it("gains a virus counter after any successful run on R&D", () => {
    const { state, cardId } = install();
    let s = apply(state, { type: "run", serverId: "rd" }).state;
    s = apply(s, { type: "continue-movement" }).state; // no ice -> successful breach
    expect(s.run).toBeNull();
    expect(s.cards[cardId]!.counters.virus).toBe(1);
  });

  it("does not gain a counter from a successful run on a different server", () => {
    const { state, cardId } = install();
    let s = apply(state, { type: "run", serverId: "hq" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.cards[cardId]!.counters.virus).toBe(0);
  });

  it("its click ability runs R&D and accesses X additional cards, X = hosted virus counters", () => {
    const { state, cardId } = install();
    let s = { ...state, cards: { ...state.cards, [cardId]: { ...state.cards[cardId]!, counters: { ...state.cards[cardId]!.counters, virus: 2 } } } };
    const result = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    s = result.state;
    const finalResult = apply(s, { type: "continue-movement" });
    const accessedCount = [...result.events, ...finalResult.events].filter((e) => e.kind === "accessed").length;
    expect(accessedCount).toBe(3); // 1 base + 2 from virus counters
  });
});
