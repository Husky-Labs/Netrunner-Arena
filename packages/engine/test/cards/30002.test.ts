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
    const options = state.pendingPrompt!.options as { id: string; label: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["credits", "draw"]);
  });

  it("gains the Corp 6 credits when that option is chosen", () => {
    const state = playWildcatStrike();
    const creditsBefore = state.corp.credits;
    const resolved = apply(state, { type: "resolve-prompt", optionId: "credits" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.pendingPrompt).toBeNull();
    expect(resolved.state.corp.credits).toBe(creditsBefore + 6);
  });

  it("draws the Corp 4 cards when that option is chosen", () => {
    const state = playWildcatStrike();
    const hqBefore = state.corp.hq.length;
    const rdBefore = state.corp.rd.length;
    const resolved = apply(state, { type: "resolve-prompt", optionId: "draw" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.corp.hq.length).toBe(hqBefore + 4);
    expect(resolved.state.corp.rd.length).toBe(rdBefore - 4);
  });
});
