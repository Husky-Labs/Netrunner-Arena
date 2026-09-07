import { legalActions, seedRng } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { chooseAction } from "../src/bot.js";
import { baselineGame, decidingSide } from "./helpers/testGame.js";

describe("chooseAction", () => {
  it("throws rather than silently picking a phantom action when given an empty action list", () => {
    const state = baselineGame();
    expect(() => chooseAction(state, "corp", [], "normal", seedRng(1))).toThrow();
  });

  it("returns the sole action unchanged, and the botRng untouched, when there is only one legal action", () => {
    const state = baselineGame();
    const side = decidingSide(state);
    const actions = legalActions(state, side);
    const only = [actions[0]!];
    const rng = seedRng(5);
    const result = chooseAction(state, side, only, "normal", rng);
    expect(result.action).toEqual(only[0]);
    expect(result.botRng).toEqual(rng);
  });

  it("is deterministic: the same state/actions/difficulty/botRng seed always yields the same choice", () => {
    const state = baselineGame();
    const side = decidingSide(state);
    const actions = legalActions(state, side);
    const first = chooseAction(state, side, actions, "normal", seedRng(123));
    const second = chooseAction(state, side, actions, "normal", seedRng(123));
    expect(second.action).toEqual(first.action);
    expect(second.botRng).toEqual(first.botRng);
  });

  it("never returns an action that isn't in the candidate list", () => {
    const state = baselineGame();
    const side = decidingSide(state);
    const actions = legalActions(state, side);
    const result = chooseAction(state, side, actions, "normal", seedRng(2));
    expect(actions).toContainEqual(result.action);
  });
});
