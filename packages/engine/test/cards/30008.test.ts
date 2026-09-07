import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { effectiveStrength } from "../../src/phases/run.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { buildIceScenario, fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30008 Leech", () => {
  it("gains a virus counter after a successful run on a central server", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30008");
    let s = apply(state, { type: "click-install", cardId }).state;
    s = apply(s, { type: "run", serverId: "rd" }).state;
    s = apply(s, { type: "continue-movement" }).state; // no ice -> straight to a successful breach
    expect(s.run).toBeNull();
    expect(s.cards[cardId]!.counters.virus).toBe(1);
  });

  it("does not gain a counter merely from installing, before any run", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30008");
    const s = apply(state, { type: "click-install", cardId }).state;
    expect(s.cards[cardId]!.counters.virus).toBe(0);
  });

  it("spends a hosted virus counter to reduce the encountered ice's strength by 1", () => {
    const { state: setup, iceIds } = buildIceScenario(["30072"], "30006"); // Palisade (str 2, +2 protecting this remote) + Cleaver
    const iceId = iceIds[0]!;
    const { state: withCard, cardId: leechId } = putInHand(setup, "runner", "30008");
    let s = apply(withCard, { type: "click-install", cardId: leechId }).state;
    s = { ...s, cards: { ...s.cards, [leechId]: { ...s.cards[leechId]!, counters: { ...s.cards[leechId]!.counters, virus: 1 } } } };

    const remoteId = Object.keys(s.corp.servers).find((id) => id.startsWith("remote-"))!;
    s = apply(s, { type: "run", serverId: remoteId as never }).state;
    s = apply(s, { type: "rez", cardId: iceId }).state;
    expect(s.run?.phase).toBe("encounter-ice");
    expect(effectiveStrength(s, iceId)).toBe(4);

    const result = apply(s, { type: "pump-strength", breakerId: leechId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(effectiveStrength(result.state, iceId)).toBe(3);
    expect(result.state.cards[leechId]!.counters.virus).toBe(0);
  });
});
