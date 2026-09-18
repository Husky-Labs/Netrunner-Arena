import { asCardCode, getCard } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame, type GameState } from "../../src/state/game.js";
import type { InstanceId } from "../../src/state/ids.js";
import { maxHandSize } from "../../src/state/player.js";
import { installAndPrepareToScore, installedId, putInHand, testSetup } from "../helpers/testGame.js";

const AGENDA = "30067"; // Offworld Office: gains credits when scored, with no prompt
const AGENDA_POINTS = agendaDef(AGENDA).agendaPoints;
const LUMINAL = "30036"; // gain 3 clicks when scored; no more scoring this turn

function agendaDef(code: string) {
  const def = getCard(asCardCode(code));
  if (def.typeCode !== "agenda") throw new Error(`${code} is not an agenda`);
  return def;
}

/** Installs each agenda fully advanced, or one counter short, then leaves the Corp `clicks` clicks and 10 credits. */
function corpTurn(clicks: number, agendas: { code: string; ready: boolean }[]): { state: GameState; ids: InstanceId[] } {
  let state = newGame(testSetup());
  const ids: InstanceId[] = [];
  for (const { code, ready } of agendas) {
    const installed = installAndPrepareToScore(state, code);
    const card = installed.state.cards[installed.cardId]!;
    const advancement = agendaDef(code).advancementCost - (ready ? 0 : 1);
    state = { ...installed.state, cards: { ...installed.state.cards, [installed.cardId]: { ...card, counters: { ...card.counters, advancement } } } };
    ids.push(installed.cardId);
  }
  return { state: { ...state, corp: { ...state.corp, clicks, credits: 10 } }, ids };
}

function act(state: GameState, action: Parameters<typeof apply>[1]): GameState {
  const result = apply(state, action);
  if (result.error) throw new Error(`${action.type}: ${result.error.message}`);
  return result.state;
}

function discardToHandSize(state: GameState): GameState {
  let s = state;
  while (s.pendingPrompt?.kind === "discard-to-hand-size") s = act(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string });
  return s;
}

describe("the scoring window after the Corp's last click (CR §5.6.2a)", () => {
  it("scores an agenda advanced with the last click, then the Runner's turn begins", () => {
    const {
      state,
      ids: [agenda],
    } = corpTurn(1, [{ code: AGENDA, ready: false }]);
    const window = act(state, { type: "click-advance", cardId: agenda! });
    expect(window.turn).toMatchObject({ activePlayer: "corp", phase: "corp-action" });
    expect(window.corp.clicks).toBe(0);
    expect(legalActions(window, "corp")).toEqual(expect.arrayContaining([{ type: "score", cardId: agenda }, { type: "pass" }]));
    expect(legalActions(window, "corp").some((a) => a.type === "click-credit" || a.type === "click-advance")).toBe(false);

    const scored = act(window, { type: "score", cardId: agenda! });
    expect(scored.corp.agendaPoints).toBe(AGENDA_POINTS);
    expect(discardToHandSize(scored).turn).toMatchObject({ activePlayer: "runner", phase: "runner-action" });
  });

  it("stays open while another agenda can be scored, and passing ends the turn without scoring it", () => {
    const {
      state,
      ids: [first, second],
    } = corpTurn(1, [
      { code: AGENDA, ready: false },
      { code: AGENDA, ready: true },
    ]);
    const window = act(act(state, { type: "click-advance", cardId: first! }), { type: "score", cardId: first! });
    expect(window.turn.phase).toBe("corp-action");
    expect(legalActions(window, "corp")).toEqual(expect.arrayContaining([{ type: "score", cardId: second }, { type: "pass" }]));

    const passed = discardToHandSize(act(window, { type: "pass" }));
    expect(passed.turn).toMatchObject({ activePlayer: "runner", phase: "runner-action" });
    expect(passed.corp.agendaPoints).toBe(AGENDA_POINTS);
    expect(passed.cards[second!]!.zone.kind).toBe("server-root");
  });

  it("isn't offered when nothing can be scored, even with a card the Corp could rez", () => {
    const {
      state,
      ids: [agenda],
    } = corpTurn(3, [{ code: AGENDA, ready: false }]);
    const nico = putInHand(state, "corp", "30037"); // Nico Campaign, rez cost 2
    const nicoInstall = apply(nico.state, { type: "click-install", cardId: nico.cardId, destination: { newRemote: true } });
    expect(nicoInstall.error).toBeUndefined();
    const s = act(nicoInstall.state, { type: "click-credit" });
    expect(legalActions(s, "corp")).toContainEqual({ type: "rez", cardId: installedId(nicoInstall) });
    expect(s.cards[agenda!]!.counters.advancement).toBeLessThan(agendaDef(AGENDA).advancementCost);

    const ended = act(s, { type: "click-credit" });
    expect(ended.turn.phase).not.toBe("corp-action");
    expect(discardToHandSize(ended).turn.activePlayer).toBe("runner");
  });

  it("keeps Luminal Transubstantiation's lock: scoring it gives 3 clicks back, and no window opens after them", () => {
    const {
      state,
      ids: [luminal, other],
    } = corpTurn(1, [
      { code: LUMINAL, ready: false },
      { code: AGENDA, ready: true },
    ]);
    const window = act(state, { type: "click-advance", cardId: luminal! });
    const scored = act(window, { type: "score", cardId: luminal! });
    expect(scored.corp.cannotScoreThisTurn).toBe(true);
    expect(scored.turn.phase).toBe("corp-action");
    expect(scored.corp.clicks).toBe(3);
    expect(legalActions(scored, "corp")).not.toContainEqual({ type: "score", cardId: other });

    let s = scored;
    for (let i = 0; i < 3; i++) s = act(s, { type: "click-credit" });
    expect(s.turn.phase).not.toBe("corp-action");
    expect(s.cards[other!]!.zone.kind).toBe("server-root");
    expect(discardToHandSize(s).turn.activePlayer).toBe("runner");
  });

  it("comes before the discard phase: the Corp scores first, then discards to hand size", () => {
    const {
      state: base,
      ids: [agenda],
    } = corpTurn(1, [{ code: AGENDA, ready: false }]);
    let state = base;
    while (state.corp.hq.length <= maxHandSize(state.corp) + 1) state = putInHand(state, "corp", "30037").state;

    const window = act(state, { type: "click-advance", cardId: agenda! });
    expect(window.pendingPrompt).toBeNull();
    expect(window.corp.hq.length).toBeGreaterThan(maxHandSize(window.corp));

    const scored = act(window, { type: "score", cardId: agenda! });
    expect(scored.corp.scoreArea).toContain(agenda);
    expect(scored.pendingPrompt).toMatchObject({ player: "corp", kind: "discard-to-hand-size" });

    const done = discardToHandSize(scored);
    expect(done.corp.hq.length).toBe(maxHandSize(done.corp));
    expect(done.turn.activePlayer).toBe("runner");
  });

  it("can only be passed while it's open", () => {
    const { state } = corpTurn(2, []);
    expect(legalActions(state, "corp")).not.toContainEqual({ type: "pass" });
    expect(apply(state, { type: "pass" }).error).toBeDefined();
  });
});
