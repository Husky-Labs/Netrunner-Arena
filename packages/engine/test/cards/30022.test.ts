import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30022 DZMZ Optimizer (partial: +1mu only)", () => {
  it("grants +1 memory unit on install", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30022");
    const muBefore = state.runner.memoryUnits.available;
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.memoryUnits.available).toBe(muBefore + 1);
  });

  it("does not (yet) discount the next program's install cost", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30022");
    const s = apply(state, { type: "click-install", cardId }).state;
    const { state: withProgram, cardId: programId } = putInHand(s, "runner", "30006"); // Cleaver, cost 3
    const before = withProgram.runner.credits;
    const result = apply(withProgram, { type: "click-install", cardId: programId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(before - 3); // full price — the discount isn't implemented yet
  });
});
