import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30034 Verbal Plasticity", () => {
  it("draws 2 cards the first time each turn you click-draw", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30034");
    const s = apply(state, { type: "click-install", cardId }).state;
    const gripBefore = s.runner.grip.length;
    const result = apply(s, { type: "click-draw" });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.grip.length).toBe(gripBefore + 2);
  });

  it("only doubles the first draw each turn", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30034");
    let s = apply(state, { type: "click-install", cardId }).state;
    s = apply(s, { type: "click-draw" }).state;
    const gripBefore = s.runner.grip.length;
    const result = apply(s, { type: "click-draw" });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.grip.length).toBe(gripBefore + 1);
  });
});
