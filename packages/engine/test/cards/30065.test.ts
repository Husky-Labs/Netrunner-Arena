import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30065 Retribution", () => {
  it("cannot be played unless the Runner is tagged", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30065");
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeDefined();
  });

  it("cannot be played while tagged if the Runner has no installed program or hardware", () => {
    const base = newGame(testSetup());
    const tagged = { ...base, runner: { ...base.runner, tags: 1 } };
    const { state, cardId } = putInHand(tagged, "corp", "30065");
    expect(state.runner.rig.programs).toEqual([]);
    expect(state.runner.rig.hardware).toEqual([]);
    expect(legalActions(state, "corp")).not.toContainEqual({ type: "play", cardId });
    expect(apply(state, { type: "play", cardId }).error?.message).toBe("No legal target: needs an installed program or hardware");
  });

  it("trashes the installed program or hardware the Corp chooses when tagged", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state: withCard, cardId: programId } = putInHand(base, "runner", "30007"); // Fermenter
    let s = { ...withCard, runner: { ...withCard.runner, memoryUnits: { available: 4, used: 0 } } };
    s = apply(s, { type: "click-install", cardId: programId }).state;
    // Fast-forward back to a Corp turn.
    for (let i = 0; i < 50 && !(s.turn.activePlayer === "corp" && !s.pendingPrompt); i++) {
      s = s.pendingPrompt
        ? apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state
        : apply(s, { type: "click-credit" }).state;
    }
    s = { ...s, runner: { ...s.runner, tags: 1 } };
    const { state: withRetribution, cardId } = putInHand(s, "corp", "30065");
    expect(withRetribution.runner.rig.programs).toContain(programId);
    const played = apply(withRetribution, { type: "play", cardId });
    expect(played.error).toBeUndefined();
    expect((played.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual([programId]);

    const result = apply(played.state, { type: "resolve-prompt", optionId: programId });
    expect(result.state.runner.rig.programs).not.toContain(programId);
    expect(result.state.runner.heap).toContain(programId);
  });
});
