import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { explainCardUnavailable } from "../../src/actions/explain.js";
import { legalActions } from "../../src/actions/legal.js";
import type { ServerId } from "../../src/state/ids.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function install() {
  const base = fastForwardToRunnerTurn(newGame(testSetup()));
  const { state, cardId } = putInHand(base, "runner", "30018");
  const installed = apply(state, { type: "click-install", cardId });
  if (installed.error) throw new Error(installed.error.message);
  return { state: installed.state, cardId };
}

describe("30018 Red Team", () => {
  it("loads 12 credits onto itself when installed", () => {
    const { state, cardId } = install();
    expect(state.cards[cardId]!.counters.credit).toBe(12);
  });

  it("offers a real choice among all 3 central servers when none have been run this turn", () => {
    const { state, cardId } = install();
    const result = apply(state, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt?.kind).toBe("effect-choice");
    const options = result.state.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["archives", "hq", "rd"]);
  });

  it("takes 3 credits from itself on a successful run", () => {
    const { state, cardId } = install();
    const withPrompt = apply(state, { type: "use-ability", cardId, abilityIndex: 0 }).state;
    const s = apply(withPrompt, { type: "resolve-prompt", optionId: "rd" }).state;
    // No ice on any central server by default — an explicit decision is still needed to enter the server.
    const result = apply(s, { type: "continue-movement" });
    expect(result.error).toBeUndefined();
    expect(result.state.run).toBeNull();
    expect(result.state.cards[cardId]!.counters.credit).toBe(9); // 12 - 3
    expect(result.state.runner.credits).toBe(state.runner.credits + 3);
  });

  it("does not offer an already-run-this-turn central again", () => {
    const { state, cardId } = install();
    let s = apply(state, { type: "use-ability", cardId, abilityIndex: 0 }).state;
    s = apply(s, { type: "resolve-prompt", optionId: "rd" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.run).toBeNull();

    // Give it another click and try again — only 2 centrals should remain.
    s = { ...s, runner: { ...s.runner, clicks: Math.max(s.runner.clicks, 1) } };
    const second = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(second.error).toBeUndefined();
    const options = second.state.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["archives", "hq"]);
  });

  it("is not legal once every central server has been run this turn, and explains why", () => {
    const { state: installed, cardId } = install();
    const state = {
      ...installed,
      runner: { ...installed.runner, clicks: 3, ranServersThisTurn: [...installed.runner.ranServersThisTurn, "hq", "rd", "archives"] as ServerId[] },
    };
    const useIt = { type: "use-ability", cardId, abilityIndex: 0 } as const;

    expect(legalActions(state, "runner")).not.toContainEqual(useIt);
    const result = apply(state, useIt);
    expect(result.error?.message).toBe("You've already run every central server this turn");
    expect(result.state.runner.clicks).toBe(3);
    expect(explainCardUnavailable(state, "runner", cardId)).toBe("You've already run every central server this turn");
  });

  it("stays legal while one central is left, and runs it without asking", () => {
    const { state: installed, cardId } = install();
    const state = { ...installed, runner: { ...installed.runner, clicks: 3, ranServersThisTurn: ["hq", "rd"] as ServerId[] } };
    const useIt = { type: "use-ability", cardId, abilityIndex: 0 } as const;

    expect(legalActions(state, "runner")).toContainEqual(useIt);
    const result = apply(state, useIt);
    expect(result.error).toBeUndefined();
    expect(result.state.run?.attackedServer).toBe("archives");
  });
});
