import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame, type GameSetup, type GameState } from "../../src/state/game.js";
import type { InstanceId } from "../../src/state/ids.js";
import { findZoneInvariantViolations } from "../../src/state/invariants.js";
import { testSetup } from "../helpers/testGame.js";

/** A setup that asks both players whether to mulligan, as the app and the sim do. */
function askedSetup(seed = 1): GameSetup {
  const setup = testSetup({ seed });
  delete setup.mulligan;
  return setup;
}

function answer(state: GameState, optionId: string) {
  const result = apply(state, { type: "resolve-prompt", optionId });
  expect(result.error).toBeUndefined();
  return result;
}

const codes = (state: GameState, ids: readonly InstanceId[]) => ids.map((id) => state.cards[id]!.code);
const sorted = (ids: readonly InstanceId[]) => [...ids].sort();

describe("mulligans (CR §1.6.6)", () => {
  it("asks the Corp first, before its first turn begins, and offers nothing else", () => {
    const state = newGame(askedSetup());
    expect(state.pendingPrompt).toMatchObject({ player: "corp", kind: "mulligan" });
    expect(legalActions(state, "corp")).toEqual([
      { type: "resolve-prompt", optionId: "keep" },
      { type: "resolve-prompt", optionId: "mulligan" },
    ]);
    expect(legalActions(state, "runner")).toEqual([]);
    expect(state.turn).toEqual({ activePlayer: "corp", turnNumber: 1, phase: "corp-turn-begin" });
    expect(state.corp.hq).toHaveLength(5);
    expect(state.runner.grip).toHaveLength(5);
    expect(state.corp.clicks).toBe(0);
    expect(apply(state, { type: "click-credit" }).error).toBeDefined();
  });

  it("asks the Runner once the Corp keeps, then starts the Corp's turn when the Runner keeps too", () => {
    const start = newGame(askedSetup());
    const corpKept = answer(start, "keep");
    expect(corpKept.events).toEqual([{ kind: "hand-kept", side: "corp" }]);
    expect(corpKept.state.corp.hq).toEqual(start.corp.hq);
    expect(corpKept.state.pendingPrompt).toMatchObject({ player: "runner", kind: "mulligan" });
    expect(legalActions(corpKept.state, "corp")).toEqual([]);
    expect(legalActions(corpKept.state, "runner")).toHaveLength(2);

    const bothKept = answer(corpKept.state, "keep");
    expect(bothKept.events[0]).toEqual({ kind: "hand-kept", side: "runner" });
    expect(bothKept.state.pendingPrompt).toBeNull();
    expect(bothKept.state.runner.grip).toEqual(start.runner.grip);
    expect(bothKept.state.turn).toEqual({ activePlayer: "corp", turnNumber: 1, phase: "corp-action" });
    expect(bothKept.state.corp.clicks).toBe(3);
    // The same game as one whose mulligans were decided up front.
    expect(bothKept.state).toEqual(newGame(testSetup()));
  });

  it("shuffles the Corp's hand into R&D and draws 5 new cards", () => {
    const start = newGame(askedSetup());
    const mulliganed = answer(start, "mulligan");
    const s = mulliganed.state;
    expect(mulliganed.events).toEqual([{ kind: "mulligan-taken", side: "corp" }]);
    expect(s.corp.hq).toHaveLength(5);
    expect(sorted([...s.corp.hq, ...s.corp.rd])).toEqual(sorted([...start.corp.hq, ...start.corp.rd]));
    expect(codes(s, s.corp.hq)).not.toEqual(codes(start, start.corp.hq));
    expect(s.corp.hq.every((id) => s.cards[id]!.zone.kind === "hq")).toBe(true);
    expect(s.corp.rd.every((id) => s.cards[id]!.zone.kind === "rd")).toBe(true);
    expect(s.rng).not.toEqual(start.rng);
    expect(s.runner).toEqual(start.runner);
    expect(findZoneInvariantViolations(s)).toEqual([]);
    // Only one mulligan: the Runner is asked next, not the Corp again.
    expect(s.pendingPrompt?.player).toBe("runner");
  });

  it("lets the Runner mulligan after the Corp keeps", () => {
    const start = newGame(askedSetup());
    const corpKept = answer(start, "keep").state;
    const mulliganed = answer(corpKept, "mulligan");
    const s = mulliganed.state;
    expect(mulliganed.events[0]).toEqual({ kind: "mulligan-taken", side: "runner" });
    expect(s.runner.grip).toHaveLength(5);
    expect(sorted([...s.runner.grip, ...s.runner.stack])).toEqual(sorted([...start.runner.grip, ...start.runner.stack]));
    expect(codes(s, s.runner.grip)).not.toEqual(codes(start, start.runner.grip));
    expect(s.runner.grip.every((id) => s.cards[id]!.zone.kind === "grip")).toBe(true);
    expect(s.runner.stack.every((id) => s.cards[id]!.zone.kind === "stack")).toBe(true);
    expect(findZoneInvariantViolations(s)).toEqual([]);
    expect(s.turn.phase).toBe("corp-action");
  });

  it("reshuffles the same way for the same seed and choices, so a rematch replays the game", () => {
    const play = (seed: number) => answer(answer(newGame(askedSetup(seed)), "mulligan").state, "mulligan").state;
    expect(play(42)).toEqual(play(42));
    const other = play(43);
    expect(codes(other, other.corp.hq)).not.toEqual(codes(play(42), play(42).corp.hq));
  });

  it("deals the same hands as mulligans decided up front", () => {
    const asked = answer(answer(newGame(askedSetup(7)), "mulligan").state, "keep").state;
    expect(asked).toEqual(newGame(testSetup({ seed: 7, mulligan: { corp: true, runner: false } })));
  });

  it("draws the Corp's first card only after both mulligans", () => {
    const corpMulliganed = answer(newGame(askedSetup()), "mulligan").state;
    expect(corpMulliganed.corp.hq).toHaveLength(5);
    expect(corpMulliganed.corp.clicks).toBe(0);
    const topOfRd = corpMulliganed.corp.rd[0]!;

    const runnerMulliganed = answer(corpMulliganed, "mulligan");
    const kinds = runnerMulliganed.events.map((e) => e.kind);
    expect(kinds.indexOf("mulligan-taken")).toBeLessThan(kinds.indexOf("turn-begins"));
    expect(runnerMulliganed.state.corp.hq).toHaveLength(6);
    expect(runnerMulliganed.state.corp.hq).toContain(topOfRd);
    expect(runnerMulliganed.state.corp.hq).toEqual([...corpMulliganed.corp.hq, topOfRd]);
  });

  it("refuses an answer that is neither keep nor mulligan", () => {
    const state = newGame(askedSetup());
    expect(apply(state, { type: "resolve-prompt", optionId: "skip" }).error).toBeDefined();
    expect(apply(state, { type: "resolve-prompt", optionId: null }).error).toBeDefined();
  });
});
