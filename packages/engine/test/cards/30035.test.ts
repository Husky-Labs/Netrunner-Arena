import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { BASE_MAX_HAND_SIZE, maxHandSize } from "../../src/state/player.js";
import { installAndPrepareToScore, testSetup } from "../helpers/testGame.js";

function withHaasBioroid() {
  const setup = testSetup();
  return { ...setup, corp: { ...setup.corp, identityCode: asCardCode("30035") } };
}

describe("30035 Haas-Bioroid: Precision Design", () => {
  it("gives the Corp +1 maximum hand size from the start of the game", () => {
    const state = newGame(withHaasBioroid());
    expect(maxHandSize(state.corp)).toBe(BASE_MAX_HAND_SIZE + 1);
  });

  it("does not affect the Runner's hand size", () => {
    const state = newGame(withHaasBioroid());
    expect(maxHandSize(state.runner)).toBe(BASE_MAX_HAND_SIZE);
  });

  it("scoring with an empty Archives is a safe no-op for the 'add from Archives' trigger", () => {
    const state = newGame(withHaasBioroid());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30067");
    expect(prepared.corp.archivesFaceUp.length + prepared.corp.archivesFaceDown.length).toBe(0);
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.hq.length).toBe(prepared.corp.hq.length); // nothing moved in
  });
});
