import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30003 Carnivore (partial: +1mu only)", () => {
  it("grants +1 memory unit on install", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30003");
    const muBefore = state.runner.memoryUnits.available;
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.memoryUnits.available).toBe(muBefore + 1);
  });

  it("cannot be installed without its 4-credit cost", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const poor = { ...base, runner: { ...base.runner, credits: 3 } };
    const { state, cardId } = putInHand(poor, "runner", "30003");
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeDefined();
  });
});
