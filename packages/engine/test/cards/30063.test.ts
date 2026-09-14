import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { effectiveStrength } from "../../src/phases/run.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { buildIceScenario } from "../helpers/runScenario.js";

function withAdvancementCounters(state: ReturnType<typeof buildIceScenario>["state"], cardId: string, amount: number) {
  const card = state.cards[cardId as never]!;
  return { ...state, cards: { ...state.cards, [cardId]: { ...card, counters: { ...card.counters, advancement: amount } } } };
}

describe("30063 Pharos", () => {
  it("stays at printed strength with fewer than 3 hosted advancement counters", () => {
    const { state, iceIds } = buildIceScenario(["30063"], "30008");
    const s = withAdvancementCounters(state, iceIds[0]!, 2);
    expect(effectiveStrength(s, iceIds[0]!)).toBe(5);
  });

  it("gets +5 strength with 3 or more hosted advancement counters", () => {
    const { state, iceIds } = buildIceScenario(["30063"], "30008");
    const s = withAdvancementCounters(state, iceIds[0]!, 3);
    expect(effectiveStrength(s, iceIds[0]!)).toBe(10);
  });

  it("can be advanced by the Corp", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    const placed = putInHand(state, "corp", "30063");
    const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
    if (installed.error) throw new Error(installed.error.message);
    const advanced = apply(installed.state, { type: "click-advance", cardId: installedId(installed) });
    expect(advanced.error).toBeUndefined();
    expect(advanced.state.cards[installedId(installed)]!.counters.advancement).toBe(1);
  });

  it("subroutines: tag, end the run, end the run", () => {
    const { state, iceIds, remoteId } = buildIceScenario(["30063"], "30008");
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    const tagsBefore = s.runner.tags;
    s = apply(s, { type: "continue-encounter" }).state;
    expect(s.runner.tags).toBe(tagsBefore + 1);
    expect(s.run).toBeNull();
  });
});
