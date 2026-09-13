import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import type { GameEvent } from "../../src/actions/types.js";
import { newGame } from "../../src/state/game.js";
import type { GameState } from "../../src/state/game.js";
import { view } from "../../src/state/view.js";
import { moveCard } from "../../src/state/zones.js";
import { putInHand, putOnTopOfRD, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

/** Runs `serverId` with `bonus` extra accesses (as Conduit or Jailbreak would add) and moves on into the breach. */
function breachWithBonus(state: GameState, serverId: "hq" | "rd", bonus: number) {
  const started = apply(state, { type: "run", serverId }).state;
  const boosted: GameState = { ...started, run: { ...started.run!, accessCountModifier: bonus } };
  return apply(boosted, { type: "continue-movement" });
}

function accessedIds(events: readonly GameEvent[]): unknown[] {
  return events.filter((e) => e.kind === "accessed").map((e) => e.cardId);
}

/** A Runner's turn with Archives emptied, so a test controls exactly what's in it. */
function withEmptyArchives(): GameState {
  const s = fastForwardToRunnerTurn(newGame(testSetup()));
  return { ...s, corp: { ...s.corp, archivesFaceUp: [], archivesFaceDown: [] } };
}

describe("breach access (CR §11.5/§11.6)", () => {
  it("accesses the top cards of R&D in order, not the top card again and again", () => {
    const state = fastForwardToRunnerTurn(newGame(testSetup()));
    // Operations: nothing to steal or trash, so the breach runs straight through.
    const third = putOnTopOfRD(state, "30064");
    const second = putOnTopOfRD(third.state, "30041");
    const top = putOnTopOfRD(second.state, "30075");
    const result = breachWithBonus(top.state, "rd", 2);
    expect(result.error).toBeUndefined();
    expect(accessedIds(result.events)).toEqual([top.cardId, second.cardId, third.cardId]);
    expect(result.state.run).toBeNull();
  });

  it("never accesses the same HQ card twice in one breach", () => {
    let state = fastForwardToRunnerTurn(newGame(testSetup()));
    state = { ...state, corp: { ...state.corp, hq: [] } };
    const a = putInHand(state, "corp", "30075");
    const b = putInHand(a.state, "corp", "30041");
    const c = putInHand(b.state, "corp", "30064");
    const result = breachWithBonus(c.state, "hq", 2);
    expect(result.error).toBeUndefined();
    expect([...accessedIds(result.events)].sort()).toEqual([a.cardId, b.cardId, c.cardId].sort());
  });

  it("doesn't offer to trash a card that's already in Archives", () => {
    let state = withEmptyArchives();
    state = { ...state, runner: { ...state.runner, credits: 10 } };
    const nico = putInHand(state, "corp", "30037"); // Nico Campaign, trash cost 2
    state = moveCard(nico.state, nico.cardId, { kind: "archives", faceup: true });
    const started = apply(state, { type: "run", serverId: "archives" }).state;
    const result = apply(started, { type: "continue-movement" });
    expect(accessedIds(result.events)).toContain(nico.cardId);
    expect(result.state.pendingPrompt).toBeNull();
    expect(result.state.runner.credits).toBe(10);
    expect(result.state.corp.archivesFaceUp).toContain(nico.cardId);
  });

  it("turns facedown Archives cards faceup, zone and all", () => {
    let state = withEmptyArchives();
    const card = putInHand(state, "corp", "30075");
    state = moveCard(card.state, card.cardId, { kind: "archives", faceup: false });
    let s = apply(state, { type: "run", serverId: "archives" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.cards[card.cardId]!.zone).toEqual({ kind: "archives", faceup: true });
    expect(view(s, "runner").cards[card.cardId]!.code).not.toBeNull();
  });

  it("ends the game the moment a steal reaches 7 points, before the turn passes to the Corp", () => {
    let state = fastForwardToRunnerTurn(newGame(testSetup()));
    state = { ...state, runner: { ...state.runner, agendaPoints: 5, clicks: 1 } };
    const agenda = putOnTopOfRD(state, "30044"); // Longevity Serum, 2 points
    const started = apply(agenda.state, { type: "run", serverId: "rd" }).state;
    const result = apply(started, { type: "continue-movement" });
    expect(result.state.winner).toBe("runner");
    expect(result.state.turn.activePlayer).toBe("runner");
    expect(result.events.some((e) => e.kind === "turn-begins")).toBe(false);
  });
});
