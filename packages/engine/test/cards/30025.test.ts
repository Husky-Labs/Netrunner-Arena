import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { effectiveBreakerStrength } from "../../src/phases/run.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30025 Echelon", () => {
  it("has printed strength 0 with only itself installed", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30025");
    const installed = apply(state, { type: "click-install", cardId }).state;
    expect(effectiveBreakerStrength(installed, cardId)).toBe(1); // +1 for itself
  });

  it("gains +1 strength for every other installed icebreaker", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const rich = { ...base, runner: { ...base.runner, credits: 20 } };
    const { state, cardId } = putInHand(rich, "runner", "30025");
    let s = apply(state, { type: "click-install", cardId }).state;
    const second = putInHand(s, "runner", "30026"); // Unity
    s = apply(second.state, { type: "click-install", cardId: second.cardId }).state;
    expect(effectiveBreakerStrength(s, cardId)).toBe(2); // itself + Unity
  });
});
