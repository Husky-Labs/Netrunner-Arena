import type { CardCode } from "@netrunner/data";
import { allocateInstanceId, apply, legalActions, newCardInstance, seedRng, type GameState, type InstanceId, type Side } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { chooseGameAction } from "../src/index.js";
import { baselineGame, decidingSide, CORP_POOL, RUNNER_POOL } from "./helpers/testGame.js";

/**
 * Replaces every card in a zone with fresh instances of a different, fixed
 * code, preserving the zone's length and each card's zone-ref shape.
 * Simulates "the opponent's hidden zone actually contains something else
 * entirely" without touching anything the acting side can legally see —
 * the core of the spec's required no-cheat invariance test: a bot that
 * secretly reads hidden zones would answer differently once their contents
 * change, while a bot that only ever reads `view()` output cannot.
 */
function replaceZoneContents(state: GameState, ids: readonly InstanceId[], replacementCode: CardCode): { state: GameState; newIds: InstanceId[] } {
  let seq = state.nextInstanceSeq;
  const cards = { ...state.cards };
  const newIds: InstanceId[] = [];
  for (const oldId of ids) {
    const oldCard = state.cards[oldId]!;
    const allocated = allocateInstanceId(seq);
    seq = allocated.nextSeq;
    delete cards[oldId];
    cards[allocated.id] = newCardInstance(allocated.id, replacementCode, oldCard.zone);
    newIds.push(allocated.id);
  }
  return { state: { ...state, cards, nextInstanceSeq: seq }, newIds };
}

describe("no-cheat invariance (spec §9.1/§9.3): the bot's chosen action must not depend on hidden information", () => {
  it("Corp's decision is unchanged when the Runner's grip and stack are swapped for different cards", () => {
    const state = baselineGame();
    const side = decidingSide(state);
    expect(side).toBe("corp");
    const actions = legalActions(state, side);
    expect(actions.length).toBeGreaterThan(1);

    const baseline = chooseGameAction(state, side, actions, "normal", seedRng(42));

    const replacementCode = RUNNER_POOL[RUNNER_POOL.length - 1]!;
    const gripSwap = replaceZoneContents(state, state.runner.grip, replacementCode);
    const stackSwap = replaceZoneContents(gripSwap.state, gripSwap.state.runner.stack, replacementCode);
    const mutated: GameState = {
      ...stackSwap.state,
      runner: { ...stackSwap.state.runner, grip: gripSwap.newIds, stack: stackSwap.newIds },
    };

    const mutatedActions = legalActions(mutated, side);
    expect(mutatedActions).toEqual(actions); // hidden-zone contents must never change what the acting side can legally do

    const afterMutation = chooseGameAction(mutated, side, mutatedActions, "normal", seedRng(42));
    expect(afterMutation.action).toEqual(baseline.action);
  });

  it("Runner's decision is unchanged when the Corp's HQ and R&D are swapped for different cards", () => {
    let state = baselineGame();
    // Fast-forward past the Corp's mandatory turn so the Runner is the acting side.
    for (let i = 0; i < 200 && decidingSide(state) === "corp"; i++) {
      const side: Side = "corp";
      const actions = legalActions(state, side);
      const choice = chooseGameAction(state, side, actions, "normal", seedRng(1 + i));
      const result = apply(state, choice.action);
      if (result.error) throw new Error(`unexpected illegal action while fast-forwarding: ${result.error.message}`);
      state = result.state;
    }
    expect(decidingSide(state)).toBe("runner");

    const side: Side = "runner";
    const actions = legalActions(state, side);
    expect(actions.length).toBeGreaterThan(1);
    const baseline = chooseGameAction(state, side, actions, "normal", seedRng(99));

    const replacementCode = CORP_POOL[CORP_POOL.length - 1]!;
    const hqSwap = replaceZoneContents(state, state.corp.hq, replacementCode);
    const rdSwap = replaceZoneContents(hqSwap.state, hqSwap.state.corp.rd, replacementCode);
    const mutated: GameState = {
      ...rdSwap.state,
      corp: { ...rdSwap.state.corp, hq: hqSwap.newIds, rd: rdSwap.newIds },
    };

    const mutatedActions = legalActions(mutated, side);
    expect(mutatedActions).toEqual(actions);

    const afterMutation = chooseGameAction(mutated, side, mutatedActions, "normal", seedRng(99));
    expect(afterMutation.action).toEqual(baseline.action);
  });
});
