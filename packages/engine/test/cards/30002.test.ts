import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function playWildcatStrike() {
  const base = newGame(testSetup());
  const state = fastForwardToRunnerTurn({ ...base, runner: { ...base.runner, credits: 20 } });
  const { state: withCard, cardId } = putInHand(state, "runner", "30002");
  const played = apply(withCard, { type: "play", cardId });
  if (played.error) throw new Error(played.error.message);
  return played.state;
}

describe("30002 Wildcat Strike", () => {
  it("presents a genuine Corp choice, not an auto-resolved effect", () => {
    const state = playWildcatStrike();
    expect(state.pendingPrompt?.kind).toBe("effect-choice");
    expect(state.pendingPrompt?.player).toBe("corp");
    const options = state.pendingPrompt!.options as readonly { id: string; label: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["credits", "draw"]);
  });

  it("gains the Runner (not the Corp) 6 credits when the Corp picks that option", () => {
    const state = playWildcatStrike();
    const runnerCreditsBefore = state.runner.credits;
    const corpCreditsBefore = state.corp.credits;
    const resolved = apply(state, { type: "resolve-prompt", optionId: "credits" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.pendingPrompt).toBeNull();
    expect(resolved.state.runner.credits).toBe(runnerCreditsBefore + 6);
    expect(resolved.state.corp.credits).toBe(corpCreditsBefore);
  });

  it("draws the Runner (not the Corp) 4 cards when the Corp picks that option", () => {
    const state = playWildcatStrike();
    const gripBefore = state.runner.grip.length;
    const stackBefore = state.runner.stack.length;
    const hqBefore = state.corp.hq.length;
    const resolved = apply(state, { type: "resolve-prompt", optionId: "draw" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.runner.grip.length).toBe(gripBefore + 4);
    expect(resolved.state.runner.stack.length).toBe(stackBefore - 4);
    expect(resolved.state.corp.hq.length).toBe(hqBefore);
  });
});
