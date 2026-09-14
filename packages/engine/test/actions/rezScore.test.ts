import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame } from "../../src/state/game.js";
import type { GameState } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";

function installInNewRemote(state: ReturnType<typeof newGame>, side: "corp", code: string) {
  const { state: withCard, cardId } = putInHand(state, side, code);
  const result = apply(withCard, { type: "click-install", cardId, destination: { newRemote: true } });
  if (result.error) throw new Error(`test setup failed: ${result.error.message}`);
  const remoteId = Object.keys(result.state.corp.servers).find((id) => id.startsWith("remote-"))!;
  return { state: result.state, cardId: installedId(result), remoteId };
}

describe("rez and score (CR §5.6.1b, §1.18)", () => {
  it("rezzes an asset by paying its printed cost", () => {
    const fresh = newGame(testSetup());
    const base = { ...fresh, corp: { ...fresh.corp, credits: 10 } };
    const { state, cardId } = installInNewRemote(base, "corp", "30037"); // Nico Campaign, cost 2
    expect(state.cards[cardId]!.rezzed).toBe(false);
    const result = apply(state, { type: "rez", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.rezzed).toBe(true);
    expect(result.state.corp.credits).toBe(state.corp.credits - 2);
  });

  it("rejects rezzing an already-rezzed card", () => {
    const fresh = newGame(testSetup());
    const base = { ...fresh, corp: { ...fresh.corp, credits: 10 } };
    const { state, cardId } = installInNewRemote(base, "corp", "30037");
    const once = apply(state, { type: "rez", cardId }).state;
    const twice = apply(once, { type: "rez", cardId });
    expect(twice.error).toBeDefined();
  });

  it("rejects scoring an agenda with insufficient advancement", () => {
    const base = newGame(testSetup());
    const { state, cardId } = installInNewRemote(base, "corp", "30044"); // Longevity Serum, needs 3 advancement
    const result = apply(state, { type: "score", cardId });
    expect(result.error).toBeDefined();
  });

  it("scores an agenda once fully advanced, adding its agenda points", () => {
    const base = newGame(testSetup());
    const { state, cardId } = installInNewRemote(base, "corp", "30044"); // 3 advancement, 2 points
    let s = { ...state, corp: { ...state.corp, credits: 10, clicks: 10 } };
    for (let i = 0; i < 3; i++) {
      const r = apply(s, { type: "click-advance", cardId });
      expect(r.error).toBeUndefined();
      s = r.state;
    }
    expect(s.cards[cardId]!.counters.advancement).toBe(3);
    const scored = apply(s, { type: "score", cardId });
    expect(scored.error).toBeUndefined();
    expect(scored.state.corp.agendaPoints).toBe(2);
    expect(scored.state.corp.scoreArea).toContain(cardId);
  });

  it("scoring is not a click action: it spends no click and works with 0 clicks left", () => {
    const base = newGame(testSetup());
    const { state, cardId } = installInNewRemote(base, "corp", "30044"); // 3 advancement, 2 points
    const advanced: GameState = {
      ...state,
      cards: { ...state.cards, [cardId]: { ...state.cards[cardId]!, counters: { ...state.cards[cardId]!.counters, advancement: 3 } } },
    };

    const withClicks = { ...advanced, corp: { ...advanced.corp, clicks: 2 } };
    const scoredWithClicks = apply(withClicks, { type: "score", cardId });
    expect(scoredWithClicks.error).toBeUndefined();
    expect(scoredWithClicks.state.corp.clicks).toBe(2);

    const outOfClicks = { ...advanced, corp: { ...advanced.corp, clicks: 0 } };
    expect(outOfClicks.turn).toMatchObject({ activePlayer: "corp", phase: "corp-action" });
    expect(legalActions(outOfClicks, "corp")).toContainEqual({ type: "score", cardId });
    const scoredOutOfClicks = apply(outOfClicks, { type: "score", cardId });
    expect(scoredOutOfClicks.error).toBeUndefined();
    expect(scoredOutOfClicks.state.corp.scoreArea).toContain(cardId);
    expect(scoredOutOfClicks.state.corp.agendaPoints).toBe(2);
    expect(scoredOutOfClicks.state.corp.clicks).toBe(0);
  });

  it("winning by 7+ agenda points ends the game immediately", () => {
    const base = newGame(testSetup());
    const scored = { ...base, corp: { ...base.corp, agendaPoints: 5 } };
    const { state, cardId } = installInNewRemote(scored, "corp", "30044");
    let s = { ...state, corp: { ...state.corp, credits: 10, clicks: 10 } };
    for (let i = 0; i < 3; i++) s = apply(s, { type: "click-advance", cardId }).state;
    const result = apply(s, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.agendaPoints).toBe(7);
    expect(result.state.winner).toBe("corp");
  });
});
