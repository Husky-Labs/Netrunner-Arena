import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

function findRemoteId(servers: Record<string, unknown>): ServerId {
  const id = Object.keys(servers).find((key) => key.startsWith("remote-"));
  if (!id) throw new Error("expected a remote server to exist");
  return id as ServerId;
}

describe("click-install (CR §8.5)", () => {
  it("installs Corp ice into a new remote's outermost position, paying its cost", () => {
    const base = newGame(testSetup());
    const withCredits = { ...base, corp: { ...base.corp, credits: 10 } };
    const { state, cardId } = putInHand(withCredits, "corp", "30038"); // Ansel 1.0, cost 6
    const result = apply(state, { type: "click-install", cardId, destination: { newRemote: true } });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(state.corp.credits - 6);
    const remoteId = findRemoteId(result.state.corp.servers);
    expect(result.state.corp.servers[remoteId]!.ice).toEqual([cardId]);
    const card = result.state.cards[cardId]!;
    expect(card.rezzed).toBe(false);
    expect(card.zone).toEqual({ kind: "server-ice", serverId: remoteId });
  });

  it("rejects installing an agenda into a central server", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30067"); // Offworld Office, agenda
    const result = apply(state, { type: "click-install", cardId, destination: { serverId: "hq" } });
    expect(result.error).toBeDefined();
  });

  it("installs an agenda into a new remote's root", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30067");
    const result = apply(state, { type: "click-install", cardId, destination: { newRemote: true } });
    expect(result.error).toBeUndefined();
    const remoteId = findRemoteId(result.state.corp.servers);
    expect(result.state.corp.servers[remoteId]!.root).toEqual([cardId]);
    // Agendas have no install cost.
    expect(result.state.corp.credits).toBe(state.corp.credits);
  });

  it("destroys a remote once its last card is removed (spec §5.1)", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30067");
    const installed = apply(state, { type: "click-install", cardId, destination: { newRemote: true } }).state;
    const remoteId = findRemoteId(installed.corp.servers);
    // Score it away (it's an 4-advancement agenda so we cheat the counters directly for this test).
    const withAdvancement = {
      ...installed,
      cards: {
        ...installed.cards,
        [cardId]: { ...installed.cards[cardId]!, counters: { ...installed.cards[cardId]!.counters, advancement: 4 } },
      },
    };
    const scored = apply(withAdvancement, { type: "score", cardId });
    expect(scored.error).toBeUndefined();
    expect(scored.state.corp.servers[remoteId]).toBeUndefined();
    expect(scored.state.corp.scoreArea).toContain(cardId);
    expect(scored.state.corp.agendaPoints).toBe(2);
  });

  it("installs a Runner program into the rig and consumes memory units", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "runner", "30007"); // Fermenter, cost 1, mu 1
    // It's the Corp's action phase in a fresh game; fast-forward to the Runner's turn.
    let s = state;
    for (let i = 0; i < 3; i++) s = apply(s, { type: "click-credit" }).state;
    if (s.pendingPrompt) s = apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state;
    expect(s.turn.activePlayer).toBe("runner");

    const result = apply(s, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.rig.programs).toEqual([cardId]);
    expect(result.state.runner.memoryUnits.used).toBe(1);
    expect(result.state.runner.credits).toBe(s.runner.credits - 1);
  });

  it("rejects a program install that would exceed available memory", () => {
    const base = newGame(testSetup());
    let s = base;
    for (let i = 0; i < 3; i++) s = apply(s, { type: "click-credit" }).state;
    if (s.pendingPrompt) s = apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state;
    // Fill all 4 base MU with two 2-cost/2-mu-ish installs is awkward with SG's
    // pool, so directly saturate memory for this test instead.
    s = { ...s, runner: { ...s.runner, memoryUnits: { available: 4, used: 4 } } };
    const withCard = putInHand(s, "runner", "30007");
    const result = apply(withCard.state, { type: "click-install", cardId: withCard.cardId });
    expect(result.error).toBeDefined();
  });
});
