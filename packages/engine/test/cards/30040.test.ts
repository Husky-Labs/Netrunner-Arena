import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

describe("30040 Seamless Launch", () => {
  it("places 2 advancement counters on an eligible installed card not installed this turn", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 20 } };
    // Install a target card, then simulate it being from an earlier turn by clearing its flag.
    const { state: withTarget, cardId: targetId } = putInHand(rich, "corp", "30073"); // any installable ice
    let s = apply(withTarget, { type: "click-install", cardId: targetId, destination: { newRemote: true } }).state;
    s = { ...s, cards: { ...s.cards, [targetId]: { ...s.cards[targetId]!, flags: {} } } };

    const { state: withCard, cardId } = putInHand(s, "corp", "30040");
    const result = apply(withCard, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[targetId]!.counters.advancement).toBe(2);
  });

  it("is a safe no-op when every installed card was installed this turn", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 20 } };
    const { state: withTarget, cardId: targetId } = putInHand(rich, "corp", "30073");
    const s = apply(withTarget, { type: "click-install", cardId: targetId, destination: { newRemote: true } }).state;
    expect(s.cards[targetId]!.flags.installedThisTurn).toBe(true);

    const { state: withCard, cardId } = putInHand(s, "corp", "30040");
    const result = apply(withCard, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[targetId]!.counters.advancement).toBe(0);
  });
});
