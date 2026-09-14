import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame, type GameState } from "../../src/state/game.js";
import { moveCard } from "../../src/state/zones.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

/** Trashes all but the top `keep` cards of the Stack, so a test controls how many are left to draw. */
function thinStack(state: GameState, keep: number): GameState {
  return state.runner.stack.slice(keep).reduce((s, id) => moveCard(s, id, { kind: "heap" }), state);
}

/**
 * Basic actions are "always available" (CR §5.2.3, §5.2.7a) and only the click has to be payable
 * (§1.16.1), so "Draw 1 card" stays legal with an empty deck and does as much as it can (§1.2.4).
 */
describe("drawing from an empty or short deck", () => {
  it("still offers the Runner's basic draw with an empty Stack; it spends the click and draws nothing", () => {
    const s = thinStack(fastForwardToRunnerTurn(newGame(testSetup())), 0);
    expect(s.runner.stack).toEqual([]);
    expect(legalActions(s, "runner")).toContainEqual({ type: "click-draw" });

    const result = apply(s, { type: "click-draw" });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.clicks).toBe(s.runner.clicks - 1);
    expect(result.state.runner.grip).toEqual(s.runner.grip);
    expect(result.events.some((e) => e.kind === "runner-drew")).toBe(false);
    expect(result.state.winner).toBeNull();
  });

  it("Verbal Plasticity draws only what's left of the Stack", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30034");
    const installed = apply(state, { type: "click-install", cardId }).state;

    const oneLeft = thinStack(installed, 1);
    const drewOne = apply(oneLeft, { type: "click-draw" });
    expect(drewOne.error).toBeUndefined();
    expect(drewOne.state.runner.grip.length).toBe(oneLeft.runner.grip.length + 1);
    expect(drewOne.state.runner.stack).toEqual([]);

    const noneLeft = thinStack(installed, 0);
    const drewNone = apply(noneLeft, { type: "click-draw" });
    expect(drewNone.error).toBeUndefined();
    expect(drewNone.state.runner.grip).toEqual(noneLeft.runner.grip);
  });

  it("VRcation draws only what's left of the Stack", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const placed = putInHand(base, "runner", "30021");
    const s = thinStack(placed.state, 2);
    const result = apply(s, { type: "play", cardId: placed.cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.grip.length).toBe(s.runner.grip.length - 1 + 2);
    expect(result.state.runner.stack).toEqual([]);
  });

  it("Wildcat Strike's draw 4 draws only what's left of the Stack", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const placed = putInHand(base, "runner", "30002");
    const s = thinStack(placed.state, 3);
    const played = apply(s, { type: "play", cardId: placed.cardId });
    expect(played.error).toBeUndefined();
    const chosen = apply(played.state, { type: "resolve-prompt", optionId: "draw" });
    expect(chosen.error).toBeUndefined();
    expect(chosen.state.runner.grip.length).toBe(s.runner.grip.length - 1 + 3);
    expect(chosen.state.runner.stack).toEqual([]);
  });

  it("still offers the Corp's basic draw with an empty R&D, and taking it loses the game (CR §1.7.2c)", () => {
    const start = newGame(testSetup());
    const s = start.corp.rd.reduce((acc, id) => moveCard(acc, id, { kind: "archives", faceup: true }), start);
    expect(s.corp.rd).toEqual([]);
    expect(legalActions(s, "corp")).toContainEqual({ type: "click-draw" });

    const result = apply(s, { type: "click-draw" });
    expect(result.error).toBeUndefined();
    expect(result.events.some((e) => e.kind === "corp-decked-out")).toBe(true);
    expect(result.state.winner).toBe("runner");
  });
});
