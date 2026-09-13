import { apply, legalActions, seedRng, type GameState } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { chooseGameAction } from "../src/index.js";
import { runValue } from "../src/policy/runner.js";
import { baselineGame, decidingSide } from "./helpers/testGame.js";

/** The Runner's first turn after a Corp turn spent only on credits, so every server is open. */
function openTableRunnerTurn(): GameState {
  let state = baselineGame();
  for (let i = 0; i < 50 && decidingSide(state) === "corp"; i++) {
    const prompt = state.pendingPrompt;
    state = prompt
      ? apply(state, { type: "resolve-prompt", optionId: prompt.options[0] as string }).state
      : apply(state, { type: "click-credit" }).state;
  }
  expect(decidingSide(state)).toBe("runner");
  return state;
}

describe("Runner policy: running", () => {
  it("runs an open server rather than drawing or taking a credit", () => {
    const state = openTableRunnerTurn();
    const choice = chooseGameAction(state, "runner", legalActions(state, "runner"), "normal", seedRng(5));
    expect(choice.action.type).toBe("run");
  });

  it("values a central it has already run this turn less", () => {
    const state = openTableRunnerTurn();
    const fresh = runValue(state, "rd");
    const alreadyRun: GameState = { ...state, runner: { ...state.runner, ranServersThisTurn: ["rd"] } };
    expect(fresh).toBeGreaterThan(0);
    expect(runValue(alreadyRun, "rd")).toBeLessThan(fresh);
  });

  it("goes into an open server once the run has started, rather than jacking out", () => {
    const state = openTableRunnerTurn();
    const running = apply(state, { type: "run", serverId: "rd" }).state;
    expect(running.run?.phase).toBe("movement");
    const choice = chooseGameAction(running, "runner", legalActions(running, "runner"), "normal", seedRng(5));
    expect(choice.action.type).toBe("continue-movement");
  });
});
