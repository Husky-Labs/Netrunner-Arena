import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import type { GameState } from "../../src/state/game.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function countAccesses(state: GameState): { accessed: number; state: GameState } {
  let s = state;
  let accessed = 0;
  for (let i = 0; i < 20 && s.run !== null; i++) {
    const options = s.pendingPrompt?.options as string[] | undefined;
    const optionId = options?.includes("skip") ? "skip" : (options?.[0] ?? null);
    const result = optionId !== null ? apply(s, { type: "resolve-prompt", optionId }) : apply(s, { type: "continue-movement" });
    accessed += result.events.filter((e) => e.kind === "accessed").length;
    s = result.state;
  }
  return { accessed, state: s };
}

describe("30013 Docklands Pass", () => {
  it("accesses 2 cards (instead of 1) the first time HQ is breached each turn", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    let s = fastForwardToRunnerTurn(state);
    const { state: withCard, cardId } = putInHand(s, "runner", "30013");
    s = apply(withCard, { type: "click-install", cardId }).state;
    const runResult = apply(s, { type: "run", serverId: "hq" });
    s = runResult.state;
    const counted = countAccesses(s);
    const accessed = runResult.events.filter((e) => e.kind === "accessed").length + counted.accessed;
    expect(accessed).toBe(2);
  });

  it("does not grant a second bonus access on a second HQ breach the same turn", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    let s = fastForwardToRunnerTurn(state);
    const { state: withCard, cardId } = putInHand(s, "runner", "30013");
    s = apply(withCard, { type: "click-install", cardId }).state;
    let runResult = apply(s, { type: "run", serverId: "hq" });
    s = runResult.state;
    let counted = countAccesses(s);
    s = counted.state;
    let accessed = runResult.events.filter((e) => e.kind === "accessed").length + counted.accessed;
    expect(accessed).toBe(2);
    expect(s.run).toBeNull();

    runResult = apply(s, { type: "run", serverId: "hq" });
    s = runResult.state;
    counted = countAccesses(s);
    s = counted.state;
    accessed = runResult.events.filter((e) => e.kind === "accessed").length + counted.accessed;
    expect(accessed).toBe(1);
  });
});
