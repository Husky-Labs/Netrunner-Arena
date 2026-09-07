import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30009 Cookbook", () => {
  it("adds a virus counter when the Runner installs a virus program", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state: withCookbook, cardId: cookbookId } = putInHand(base, "runner", "30009");
    let s = apply(withCookbook, { type: "click-install", cardId: cookbookId }).state;
    const { state: withVirus, cardId: virusId } = putInHand(s, "runner", "30008"); // Leech, a plain Virus program
    s = apply(withVirus, { type: "click-install", cardId: virusId }).state;
    expect(s.cards[virusId]!.counters.virus).toBe(1);
  });

  it("does not add a counter when installing a non-virus program", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state: withCookbook, cardId: cookbookId } = putInHand(base, "runner", "30009");
    let s = apply(withCookbook, { type: "click-install", cardId: cookbookId }).state;
    const { state: withProgram, cardId: programId } = putInHand(s, "runner", "30006"); // Cleaver, Icebreaker (not Virus)
    s = apply(withProgram, { type: "click-install", cardId: programId }).state;
    expect(s.cards[programId]!.counters.virus).toBe(0);
  });
});
