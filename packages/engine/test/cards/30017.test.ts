import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { putInHand } from "../helpers/testGame.js";
import { buildIceScenario } from "../helpers/runScenario.js";

function setupRezzedHost() {
  const { state, iceIds, breakerId } = buildIceScenario(["30072"], "30006"); // Palisade (single ETR sub) + Cleaver
  const iceId = iceIds[0]!;
  const remoteId = Object.keys(state.corp.servers).find((k) => k.startsWith("remote-")) as never;
  let s = apply(state, { type: "run", serverId: remoteId }).state;
  s = apply(s, { type: "rez", cardId: iceId }).state;
  // Palisade is at strength 4 here (printed 2 + 2 while protecting this
  // remote) — pump Cleaver (base 3) up by 1 before it can interface.
  s = apply(s, { type: "pump-strength", breakerId, abilityIndex: 0 }).state;
  // Break Palisade's ETR sub so the run completes cleanly instead of ending here.
  s = apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 }).state;
  s = apply(s, { type: "continue-encounter" }).state;
  expect(s.run?.phase).toBe("movement");
  s = apply(s, { type: "continue-movement" }).state; // no more ice, empty remote root -> clean breach
  expect(s.run).toBeNull();
  return { state: s, iceId };
}

describe("30017 Tranquilizer", () => {
  it("places 1 virus counter on install and does not yet derez its host", () => {
    const { state, iceId } = setupRezzedHost();
    const { state: withCard, cardId } = putInHand(state, "runner", "30017");
    const result = apply(withCard, { type: "click-install", cardId, hostTarget: iceId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.counters.virus).toBe(1);
    expect(result.state.cards[iceId]!.rezzed).toBe(true);
  });

  it("derezzes its host once it accumulates 3+ virus counters", () => {
    const { state, iceId } = setupRezzedHost();
    const { state: withCard, cardId } = putInHand(state, "runner", "30017");
    let s = apply(withCard, { type: "click-install", cardId, hostTarget: iceId }).state;
    // Force 2 more counters directly, then let the next runner-turn-begins trigger add the 3rd.
    s = { ...s, cards: { ...s.cards, [cardId]: { ...s.cards[cardId]!, counters: { ...s.cards[cardId]!.counters, virus: 2 } } } };
    expect(s.cards[iceId]!.rezzed).toBe(true);

    let cycled = s;
    for (let i = 0; i < 50 && !(cycled.turn.activePlayer === "corp" && !cycled.pendingPrompt); i++) {
      cycled = cycled.pendingPrompt
        ? apply(cycled, { type: "resolve-prompt", optionId: cycled.pendingPrompt.options[0] as string }).state
        : apply(cycled, { type: "click-credit" }).state;
    }
    for (let i = 0; i < 50 && !(cycled.turn.activePlayer === "runner" && !cycled.pendingPrompt); i++) {
      cycled = cycled.pendingPrompt
        ? apply(cycled, { type: "resolve-prompt", optionId: cycled.pendingPrompt.options[0] as string }).state
        : apply(cycled, { type: "click-credit" }).state;
    }
    expect(cycled.cards[cardId]!.counters.virus).toBe(3);
    expect(cycled.cards[iceId]!.rezzed).toBe(false);
  });
});
