import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30022 DZMZ Optimizer", () => {
  it("grants +1 memory unit on install", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30022");
    const muBefore = state.runner.memoryUnits.available;
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.memoryUnits.available).toBe(muBefore + 1);
  });

  it("discounts the first program installed this turn by 1 credit", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30022");
    const s = apply(state, { type: "click-install", cardId }).state;
    const { state: withProgram, cardId: programId } = putInHand(s, "runner", "30006"); // Cleaver, cost 3
    const before = withProgram.runner.credits;
    const result = apply(withProgram, { type: "click-install", cardId: programId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(before - 2); // 3 - 1
  });

  it("does not discount a second program installed the same turn", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30022");
    let s = apply(state, { type: "click-install", cardId }).state;
    const first = putInHand(s, "runner", "30006"); // Cleaver, cost 3
    s = apply(first.state, { type: "click-install", cardId: first.cardId }).state;

    const second = putInHand(s, "runner", "30008"); // Leech, cost 1
    const before = second.state.runner.credits;
    const result = apply(second.state, { type: "click-install", cardId: second.cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(before - 1); // full price — the discount was already spent this turn
  });

  it("does not discount hardware or resources", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const rich = { ...base, runner: { ...base.runner, credits: 20 } };
    const { state, cardId } = putInHand(rich, "runner", "30022");
    const s = apply(state, { type: "click-install", cardId }).state;
    const { state: withCard, cardId: resourceId } = putInHand(s, "runner", "30018"); // Red Team, cost 5
    const before = withCard.runner.credits;
    const result = apply(withCard, { type: "click-install", cardId: resourceId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(before - 5); // full price, unaffected
  });
});
