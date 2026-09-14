import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import type { GameEvent } from "../../src/actions/types.js";
import { newGame, type GameState } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { putInHand, putOnTopOfRD, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

/**
 * Whatever the last click causes — a steal, a run ending, a discard phase
 * ending, an operation's or event's prompt — resolves before the turn
 * passes (CR §5.4.2), not after the next turn has begun.
 */

function withLastClick(state: GameState): GameState {
  return state.turn.activePlayer === "runner"
    ? { ...state, runner: { ...state.runner, clicks: 1 } }
    : { ...state, corp: { ...state.corp, clicks: 1 } };
}

function indexOfEvent(events: readonly GameEvent[], kind: string, side?: string): number {
  return events.findIndex((e) => e.kind === kind && (side === undefined || e["side"] === side));
}

function optionIds(state: GameState): string[] {
  return (state.pendingPrompt?.options ?? []).map((o) => (typeof o === "string" ? o : (o as { id: string }).id));
}

/** A run straight into a server with no ice (every central in a new game), with the Runner's last click. */
function lastClickRun(state: GameState, serverId: ServerId) {
  const started = apply(withLastClick(state), { type: "run", serverId });
  expect(started.error).toBeUndefined();
  return apply(started.state, { type: "continue-movement" });
}

describe("the Runner's last click is a run", () => {
  it("offers Pantograph's install after a steal while it's still the Runner's turn", () => {
    let s = fastForwardToRunnerTurn(newGame(testSetup()));
    s = { ...s, runner: { ...s.runner, credits: 20 } };
    const pantograph = putInHand(s, "runner", "30023");
    s = apply(pantograph.state, { type: "click-install", cardId: pantograph.cardId }).state;
    const leech = putInHand(s, "runner", "30008");
    s = putOnTopOfRD(leech.state, "30067").state; // Offworld Office

    const breached = lastClickRun(s, "rd");
    expect(breached.error).toBeUndefined();
    expect(breached.events.some((e) => e.kind === "stolen")).toBe(true);
    expect(breached.events.some((e) => e.kind === "turn-begins")).toBe(false);
    expect(breached.state.turn).toMatchObject({ activePlayer: "runner", phase: "runner-action" });
    expect(breached.state.pendingPrompt?.player).toBe("runner");
    expect(optionIds(breached.state)).toContain(leech.cardId);

    const installed = apply(breached.state, { type: "resolve-prompt", optionId: leech.cardId });
    expect(installed.error).toBeUndefined();
    expect(installed.state.runner.rig.programs).toContain(leech.cardId);
    expect(installed.state.turn.activePlayer).toBe("corp");
    expect(indexOfEvent(installed.events, "run-complete")).toBeLessThan(indexOfEvent(installed.events, "turn-begins", "corp"));
  });

  it("places Leech's counter before the Corp's turn begins", () => {
    let s = fastForwardToRunnerTurn(newGame(testSetup()));
    const leech = putInHand({ ...s, runner: { ...s.runner, credits: 20 } }, "runner", "30008");
    s = apply(leech.state, { type: "click-install", cardId: leech.cardId }).state;

    const result = lastClickRun(s, "archives");
    expect(result.error).toBeUndefined();
    expect(result.state.cards[leech.cardId]!.counters["virus"]).toBe(1);
    const counter = indexOfEvent(result.events, "virus-counter-added");
    expect(counter).toBeGreaterThanOrEqual(0);
    expect(counter).toBeLessThan(indexOfEvent(result.events, "turn-begins", "corp"));
  });

  describe("Zahya Sadeghi", () => {
    function zahyaTurn(): GameState {
      const setup = testSetup();
      const s = fastForwardToRunnerTurn(newGame({ ...setup, runner: { ...setup.runner, identityCode: asCardCode("30010") } }));
      // A card with no trash cost on top of R&D, so each access asks nothing.
      return putOnTopOfRD(s, "30038").state; // Ansel 1.0
    }

    it("pays its credit on the Runner's turn", () => {
      const result = lastClickRun(zahyaTurn(), "rd");
      expect(result.error).toBeUndefined();
      const credit = indexOfEvent(result.events, "gained-credits", "runner");
      expect(credit).toBeGreaterThanOrEqual(0);
      expect(credit).toBeLessThan(indexOfEvent(result.events, "turn-begins", "corp"));
    });

    it("pays only once per turn when the second run is the last click", () => {
      let s = zahyaTurn();
      s = apply(s, { type: "run", serverId: "rd" }).state;
      s = apply(s, { type: "continue-movement" }).state;
      const creditsAfterFirst = s.runner.credits;

      const result = lastClickRun(s, "rd");
      expect(result.error).toBeUndefined();
      expect(result.state.turn.activePlayer).toBe("corp");
      expect(indexOfEvent(result.events, "gained-credits", "runner")).toBe(-1);
      expect(result.state.runner.credits).toBe(creditsAfterFirst);
    });
  });
});

describe("Jinteki: Restoring Humanity", () => {
  it("gains its credit when the Corp's discard phase ends, before the Runner's turn begins", () => {
    const setup = testSetup();
    let s = newGame({ ...setup, corp: { ...setup.corp, identityCode: asCardCode("30043") } });
    const facedown = s.corp.rd[0]!;
    s = {
      ...s,
      cards: { ...s.cards, [facedown]: { ...s.cards[facedown]!, zone: { kind: "archives", faceup: false }, facedown: true } },
      // HQ trimmed to the max hand size, so the discard phase asks nothing.
      corp: { ...s.corp, rd: s.corp.rd.slice(1), archivesFaceDown: [facedown], hq: s.corp.hq.slice(0, 5) },
    };

    const result = apply(withLastClick(s), { type: "click-credit" });
    expect(result.error).toBeUndefined();
    expect(result.state.turn.activePlayer).toBe("runner");
    const discardEnds = indexOfEvent(result.events, "corp-discard-ends");
    const credit = indexOfEvent(result.events, "gained-credits", "corp");
    const runnerTurn = indexOfEvent(result.events, "turn-begins", "runner");
    expect(discardEnds).toBeGreaterThanOrEqual(0);
    expect(credit).toBeGreaterThan(discardEnds);
    expect(credit).toBeLessThan(runnerTurn);
  });
});

describe("a card played with the last click asks something", () => {
  it("keeps the Corp's action phase open until its operation's prompt is answered", () => {
    let s = newGame(testSetup());
    s = { ...s, corp: { ...s.corp, credits: 20, hq: s.corp.hq.slice(0, 1) } };
    const hansei = putInHand(s, "corp", "30048"); // Hansei Review: trash 1 card from HQ

    const played = apply(withLastClick(hansei.state), { type: "play", cardId: hansei.cardId });
    expect(played.error).toBeUndefined();
    expect(played.state.pendingPrompt?.player).toBe("corp");
    expect(played.state.turn).toMatchObject({ activePlayer: "corp", phase: "corp-action" });
    expect(played.events.some((e) => e.kind === "turn-begins")).toBe(false);

    const answered = apply(played.state, { type: "resolve-prompt", optionId: optionIds(played.state)[0]! });
    expect(answered.error).toBeUndefined();
    expect(answered.state.turn.activePlayer).toBe("runner");
  });

  it("keeps the Runner's action phase open until the Corp answers the Runner's event", () => {
    let s = fastForwardToRunnerTurn(newGame(testSetup()));
    s = { ...s, runner: { ...s.runner, credits: 10 } };
    const wildcat = putInHand(s, "runner", "30002"); // Wildcat Strike: the Corp chooses

    const played = apply(withLastClick(wildcat.state), { type: "play", cardId: wildcat.cardId });
    expect(played.error).toBeUndefined();
    expect(played.state.pendingPrompt?.player).toBe("corp");
    expect(played.state.turn).toMatchObject({ activePlayer: "runner", phase: "runner-action" });
    expect(played.events.some((e) => e.kind === "turn-begins")).toBe(false);

    const answered = apply(played.state, { type: "resolve-prompt", optionId: "credits" });
    expect(answered.error).toBeUndefined();
    expect(answered.state.turn.activePlayer).toBe("corp");
  });
});
