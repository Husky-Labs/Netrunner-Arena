import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30060 Above the Law", () => {
  it("trashes the Runner's only installed resource when scored", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state: withResource, cardId: resourceId } = putInHand(base, "runner", "30009");
    const installed = apply(withResource, { type: "click-install", cardId: resourceId }).state;

    // Fast-forward back to a Corp turn to score.
    let s = installed;
    for (let i = 0; i < 50 && !(s.turn.activePlayer === "corp" && !s.pendingPrompt); i++) {
      s = s.pendingPrompt
        ? apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state
        : apply(s, { type: "click-credit" }).state;
    }
    const { state: prepared, cardId } = installAndPrepareToScore(s, "30060");
    expect(prepared.runner.rig.resources).toContain(resourceId);
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.rig.resources).not.toContain(resourceId);
    expect(result.state.runner.heap).toContain(resourceId);
  });

  it("is a safe no-op when the Runner has no installed resources", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30060");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.rig.resources).toEqual([]);
  });
});
