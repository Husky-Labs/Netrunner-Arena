import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";

// Regolith is an asset, not an agenda — reuse a quick install helper via click-install directly.
function installAsset(code: string) {
  const base = newGame(testSetup());
  const rich = { ...base, corp: { ...base.corp, credits: 20 } };
  const { state: withCard, cardId } = putInHand(rich, "corp", code);
  const installed = apply(withCard, { type: "click-install", cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  return { state: installed.state, cardId: installedId(installed) };
}

describe("30071 Regolith Mining License", () => {
  it("loads 15 credits when rezzed", () => {
    const { state, cardId } = installAsset("30071");
    const result = apply(state, { type: "rez", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.counters.credit).toBe(15);
  });

  it("the ability isn't available before it's rezzed", () => {
    const { state, cardId } = installAsset("30071");
    const result = apply(state, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(result.error).toBeDefined();
  });

  it("click: takes 3 credits, and is trashed once emptied (after 5 uses of 15/3)", () => {
    const { state, cardId } = installAsset("30071");
    let s = apply(state, { type: "rez", cardId }).state;
    s = { ...s, corp: { ...s.corp, clicks: 10 } };
    for (let i = 0; i < 4; i++) {
      const r = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
      expect(r.error).toBeUndefined();
      s = r.state;
      expect(s.cards[cardId]!.zone.kind).not.toBe("archives"); // still around
    }
    expect(s.cards[cardId]!.counters.credit).toBe(3);
    const creditsBefore = s.corp.credits;
    const final = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(final.error).toBeUndefined();
    expect(final.state.corp.credits).toBe(creditsBefore + 3);
    expect(final.state.corp.archivesFaceUp).toContain(cardId);
  });
});
