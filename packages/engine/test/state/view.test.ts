import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { newCardInstance } from "../../src/state/card.js";
import { newGame, type GameState } from "../../src/state/game.js";
import { allocateInstanceId } from "../../src/state/ids.js";
import { view } from "../../src/state/view.js";
import { testSetup } from "../helpers/testGame.js";

/** Installs a piece of ice directly into a server for test purposes (no install action exists until M4). */
function installTestIce(state: GameState, code: string, rezzed: boolean): GameState {
  const { id, nextSeq } = allocateInstanceId(state.nextInstanceSeq);
  const zone = { kind: "server-ice" as const, serverId: "hq" as const };
  const card = { ...newCardInstance(id, asCardCode(code), zone), rezzed };
  return {
    ...state,
    nextInstanceSeq: nextSeq,
    cards: { ...state.cards, [id]: card },
    corp: { ...state.corp, servers: { ...state.corp.servers, hq: { ...state.corp.servers.hq, ice: [id] } } },
  };
}

describe("view() redaction (spec §3.4, §9.1)", () => {
  it("hides Corp HQ contents from the Runner", () => {
    const state = newGame(testSetup());
    const runnerView = view(state, "runner");
    for (const id of state.corp.hq) {
      expect(runnerView.cards[id]!.code).toBeNull();
    }
  });

  it("hides R&D order/identity from the Runner", () => {
    const state = newGame(testSetup());
    const runnerView = view(state, "runner");
    for (const id of state.corp.rd) {
      expect(runnerView.cards[id]!.code).toBeNull();
    }
  });

  it("hides the Runner's grip and stack from the Corp", () => {
    const state = newGame(testSetup());
    const corpView = view(state, "corp");
    for (const id of [...state.runner.grip, ...state.runner.stack]) {
      expect(corpView.cards[id]!.code).toBeNull();
    }
  });

  it("shows a player their own hand and deck", () => {
    const state = newGame(testSetup());
    const corpView = view(state, "corp");
    const runnerView = view(state, "runner");
    for (const id of state.corp.hq) expect(corpView.cards[id]!.code).not.toBeNull();
    for (const id of state.corp.rd) expect(corpView.cards[id]!.code).not.toBeNull();
    for (const id of state.runner.grip) expect(runnerView.cards[id]!.code).not.toBeNull();
    for (const id of state.runner.stack) expect(runnerView.cards[id]!.code).not.toBeNull();
  });

  it("hides an unrezzed Corp ice's identity from the Runner, but reveals it once rezzed", () => {
    const unrezzed = installTestIce(newGame(testSetup()), "30038", false);
    const rezzed = installTestIce(newGame(testSetup()), "30038", true);

    const iceId = unrezzed.corp.servers["hq"]!.ice[0]!;
    expect(view(unrezzed, "runner").cards[iceId]!.code).toBeNull();
    expect(view(rezzed, "runner").cards[iceId]!.code).toBe("30038");
    // The Corp always knows their own ice, rezzed or not.
    expect(view(unrezzed, "corp").cards[iceId]!.code).toBe("30038");
  });

  it("two states differing only in hidden-zone contents produce identical opposing views", () => {
    const stateA = newGame(testSetup({ seed: 7 }));
    const stateB = newGame(testSetup({ seed: 8 }));
    // Different seeds deal different cards into HQ/R&D...
    const dealtCodesA = stateA.corp.hq.map((id) => stateA.cards[id]!.code);
    const dealtCodesB = stateB.corp.hq.map((id) => stateB.cards[id]!.code);
    expect(dealtCodesA).not.toEqual(dealtCodesB);
    // ...but from the Runner's perspective, every one of those cards must be
    // uniformly hidden, regardless of which physical cards they actually are.
    const viewA = view(stateA, "runner");
    const viewB = view(stateB, "runner");
    const hqCodesA = stateA.corp.hq.map((id) => viewA.cards[id]!.code);
    const hqCodesB = stateB.corp.hq.map((id) => viewB.cards[id]!.code);
    expect(hqCodesA).toEqual(hqCodesA.map(() => null));
    expect(hqCodesB).toEqual(hqCodesB.map(() => null));
  });

  it("reveals the card the Runner is deciding whether to trash, and only that card", () => {
    const base = newGame(testSetup());
    const [accessedId, otherId] = base.corp.rd;
    const state: GameState = {
      ...base,
      pendingPrompt: { player: "runner", kind: "access-trash-decision", options: ["trash", "skip"], min: 1, max: 1, source: accessedId! },
    };
    const runnerView = view(state, "runner");
    expect(runnerView.cards[accessedId!]!.code).toBe(state.cards[accessedId!]!.code);
    expect(runnerView.cards[otherId!]!.code).toBeNull();
    // Any other prompt sourced from a hidden card reveals nothing.
    const otherPrompt: GameState = { ...state, pendingPrompt: { ...state.pendingPrompt!, kind: "effect-choice" } };
    expect(view(otherPrompt, "runner").cards[accessedId!]!.code).toBeNull();
  });

  it("keeps advancement counters visible even on a hidden card (they're public tokens)", () => {
    let state = installTestIce(newGame(testSetup()), "30038", false);
    const iceId = state.corp.servers["hq"]!.ice[0]!;
    state = { ...state, cards: { ...state.cards, [iceId]: { ...state.cards[iceId]!, counters: { ...state.cards[iceId]!.counters, advancement: 2 } } } };
    const runnerView = view(state, "runner");
    expect(runnerView.cards[iceId]!.code).toBeNull();
    expect(runnerView.cards[iceId]!.counters.advancement).toBe(2);
  });
});
