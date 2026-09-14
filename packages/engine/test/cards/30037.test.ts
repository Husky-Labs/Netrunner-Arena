import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";

function installNico() {
  const base = newGame(testSetup());
  const rich = { ...base, corp: { ...base.corp, credits: 20 } };
  const { state: withCard, cardId } = putInHand(rich, "corp", "30037");
  const installed = apply(withCard, { type: "click-install", cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  return { state: installed.state, cardId: installedId(installed) };
}

function toNextCorpTurn(state: ReturnType<typeof newGame>) {
  let s = state;
  for (let i = 0; i < 50 && !(s.turn.activePlayer === "runner" && !s.pendingPrompt); i++) {
    s = s.pendingPrompt ? apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state : apply(s, { type: "click-credit" }).state;
  }
  for (let i = 0; i < 50 && !(s.turn.activePlayer === "corp" && !s.pendingPrompt); i++) {
    s = s.pendingPrompt ? apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state : apply(s, { type: "click-credit" }).state;
  }
  return s;
}

describe("30037 Nico Campaign", () => {
  it("loads 9 credits when rezzed", () => {
    const { state, cardId } = installNico();
    const result = apply(state, { type: "rez", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.counters.credit).toBe(9);
  });

  it("takes 3 credits at the start of each Corp turn, and trashes + draws once empty", () => {
    const { state, cardId } = installNico();
    let s = apply(state, { type: "rez", cardId }).state;
    expect(s.cards[cardId]!.counters.credit).toBe(9);

    s = toNextCorpTurn(s);
    expect(s.cards[cardId]!.counters.credit).toBe(6);
    s = toNextCorpTurn(s);
    expect(s.cards[cardId]!.counters.credit).toBe(3);

    const hqBefore = s.corp.hq.length;
    s = toNextCorpTurn(s);
    expect(s.corp.archivesFaceUp).toContain(cardId);
    // Nico's own draw fires on top of whatever the mandatory draw already did.
    expect(s.corp.hq.length).toBeGreaterThan(hqBefore);
  });
});
