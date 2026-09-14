import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";

describe("30040 Seamless Launch", () => {
  it("places 2 advancement counters on the installed card the Corp chooses, among those not installed this turn", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 20 } };
    // Install a target card, then simulate it being from an earlier turn by clearing its flag.
    const target = putInHand(rich, "corp", "30073"); // any installable ice
    const installed = apply(target.state, { type: "click-install", cardId: target.cardId, destination: { newRemote: true } });
    const targetId = installedId(installed);
    let s = { ...installed.state, cards: { ...installed.state.cards, [targetId]: { ...installed.state.cards[targetId]!, flags: {} } } };
    // And one installed this turn, which isn't eligible.
    const fresh = putInHand(s, "corp", "30055");
    s = apply(fresh.state, { type: "click-install", cardId: fresh.cardId, destination: { newRemote: true } }).state;

    const { state: withCard, cardId } = putInHand(s, "corp", "30040");
    const played = apply(withCard, { type: "play", cardId });
    expect(played.error).toBeUndefined();
    expect(played.state.pendingPrompt?.kind).toBe("choose-card");
    expect((played.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual([targetId]);

    const result = apply(played.state, { type: "resolve-prompt", optionId: targetId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[targetId]!.counters.advancement).toBe(2);
  });

  it("is a safe no-op when every installed card was installed this turn", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 20 } };
    const target = putInHand(rich, "corp", "30073");
    const installed = apply(target.state, { type: "click-install", cardId: target.cardId, destination: { newRemote: true } });
    const targetId = installedId(installed);
    const s = installed.state;
    expect(s.cards[targetId]!.flags.installedThisTurn).toBe(true);

    const { state: withCard, cardId } = putInHand(s, "corp", "30040");
    const result = apply(withCard, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull();
    expect(result.state.cards[targetId]!.counters.advancement).toBe(0);
  });
});
