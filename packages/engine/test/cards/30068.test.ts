import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, testSetup } from "../helpers/testGame.js";

describe("30068 Orbital Superiority", () => {
  it("gives the Runner a tag when scored while they are untagged", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30068");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.tags).toBe(1);
  });

  it("deals 4 meat damage instead when the Runner is already tagged", () => {
    const state = newGame(testSetup());
    const tagged = { ...state, runner: { ...state.runner, tags: 1 } };
    const { state: prepared, cardId } = installAndPrepareToScore(tagged, "30068");
    const gripBefore = prepared.runner.grip.length;
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.tags).toBe(1); // unchanged, no new tag
    if (result.state.winner === "corp") {
      expect(gripBefore).toBeLessThan(4); // flatlined because they had fewer than 4 cards
    } else {
      expect(result.state.runner.grip.length).toBe(gripBefore - 4);
    }
  });
});
