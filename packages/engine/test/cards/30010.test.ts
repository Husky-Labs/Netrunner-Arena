import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function withZahya() {
  const setup = testSetup();
  return { ...setup, runner: { ...setup.runner, identityCode: asCardCode("30010") } };
}

describe("30010 Zahya Sadeghi: Versatile Smuggler", () => {
  it("gains 1 credit per card accessed after a run on R&D ends", () => {
    let state = fastForwardToRunnerTurn(newGame(withZahya()));
    const creditsBefore = state.runner.credits;
    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    expect(state.run).toBeNull();
    expect(state.runner.credits).toBe(creditsBefore + 1); // 1 card accessed by default
  });

  it("does not trigger for a run on Archives", () => {
    let state = fastForwardToRunnerTurn(newGame(withZahya()));
    const creditsBefore = state.runner.credits;
    state = apply(state, { type: "run", serverId: "archives" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    expect(state.runner.credits).toBe(creditsBefore);
  });

  it("is once per turn", () => {
    let state = fastForwardToRunnerTurn(newGame(withZahya()));
    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    const creditsBefore = state.runner.credits;
    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    expect(state.runner.credits).toBe(creditsBefore); // no second bonus this turn
  });

  it("isn't used up by a run that accessed nothing", () => {
    let state = fastForwardToRunnerTurn(newGame(withZahya()));
    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "jack-out" }).state;
    const creditsBefore = state.runner.credits;
    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    expect(state.runner.credits).toBe(creditsBefore + 1);
  });
});
