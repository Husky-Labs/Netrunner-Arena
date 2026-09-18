import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newCardInstance } from "../../src/state/card.js";
import { newGame, type GameState } from "../../src/state/game.js";
import { allocateInstanceId, type InstanceId, type ServerId } from "../../src/state/ids.js";
import { revealedView, view } from "../../src/state/view.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";

/** Installs a piece of ice straight into HQ's server, skipping the install action and its costs. */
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

/** `state` with the Runner mid-access on `cardId`, deciding whether to trash it — the moment `view()` shows them the card. */
function accessing(state: GameState, cardId: InstanceId): GameState {
  return { ...state, pendingPrompt: { player: "runner", kind: "access-trash-decision", options: ["trash", "skip"], min: 1, max: 1, source: cardId } };
}

describe("view() redaction (spec §3.4, §9.1)", () => {
  it("hides Corp HQ contents from the Runner", () => {
    const state = newGame(testSetup());
    const runnerView = view(state, "runner");
    expect(runnerView.corp.hq).toHaveLength(state.corp.hq.length);
    for (const id of runnerView.corp.hq) {
      expect(runnerView.cards[id]!.code).toBeNull();
    }
  });

  it("hides R&D order/identity from the Runner", () => {
    const state = newGame(testSetup());
    const runnerView = view(state, "runner");
    expect(runnerView.corp.rd).toHaveLength(state.corp.rd.length);
    for (const id of runnerView.corp.rd) {
      expect(runnerView.cards[id]!.code).toBeNull();
    }
  });

  it("hides the Runner's grip and stack from the Corp", () => {
    const state = newGame(testSetup());
    const corpView = view(state, "corp");
    for (const id of [...corpView.runner.grip, ...corpView.runner.stack]) {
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
    const hiddenA = [...viewA.corp.hq, ...viewA.corp.rd].map((id) => viewA.cards[id]);
    const hiddenB = [...viewB.corp.hq, ...viewB.corp.rd].map((id) => viewB.cards[id]);
    expect(hiddenA).toEqual(hiddenB);
    expect(hiddenA.every((card) => card!.code === null)).toBe(true);
  });

  it("reveals the card the Runner is deciding whether to trash, and only that card", () => {
    const base = newGame(testSetup());
    const state = accessing(base, base.corp.rd[0]!);
    const runnerView = view(state, "runner");
    // R&D's top card, named by its place.
    expect(runnerView.pendingPrompt!.source).toBe("rd-0");
    expect(runnerView.cards["rd-0" as InstanceId]!.code).toBe(state.cards[base.corp.rd[0]!]!.code);
    expect(runnerView.cards["rd-1" as InstanceId]!.code).toBeNull();
    // Any other prompt sourced from a hidden card reveals nothing.
    const otherPrompt: GameState = { ...state, pendingPrompt: { ...state.pendingPrompt!, kind: "effect-choice", options: [] } };
    expect(view(otherPrompt, "runner").cards["rd-0" as InstanceId]!.code).toBeNull();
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

describe("ids can't follow a card the viewer can't see (spec §9.1)", () => {
  it("a card the Runner saw can't be picked out of HQ, or out of R&D once it's shuffled in", () => {
    const base = newGame(testSetup());
    const agenda = putInHand(base, "corp", "30067"); // Offworld Office
    const sprint = putInHand(agenda.state, "corp", "30041");
    const mentions = (value: unknown) => JSON.stringify(value).includes(`"${agenda.cardId}"`);

    // Shown to the Runner on access, the agenda is a place in HQ, not an id.
    const seen = view(accessing(sprint.state, agenda.cardId), "runner");
    expect(seen.pendingPrompt!.source).toMatch(/^hq-\d+$/);
    expect(seen.cards[seen.pendingPrompt!.source!]!.code).toBe("30067");
    expect(mentions(seen)).toBe(false);

    // Sprint shuffles it into R&D. The Corp's choice doesn't name it to the Runner either.
    let s = apply(sprint.state, { type: "play", cardId: sprint.cardId }).state;
    expect(mentions(view(s, "runner"))).toBe(false);
    s = apply(s, { type: "resolve-prompt", optionId: agenda.cardId }).state;
    s = apply(s, { type: "resolve-prompt", optionId: (s.pendingPrompt!.options as readonly { id: string }[])[0]!.id }).state;
    expect(s.corp.rd).toContain(agenda.cardId);

    const after = view(s, "runner");
    expect(mentions(after)).toBe(false);
    expect(after.corp.rd).toEqual(after.corp.rd.map((_, i) => `rd-${i}`));
    // However the shuffle came out, the Runner sees the same thing.
    const reordered: GameState = { ...s, corp: { ...s.corp, rd: [...s.corp.rd].reverse(), hq: [...s.corp.hq].reverse() } };
    expect(view(reordered, "runner")).toEqual(after);
  });

  it("a card installed facedown from HQ gets an id nothing has used for it, and keeps it in place", () => {
    const base = newGame(testSetup());
    const agenda = putInHand(base, "corp", "30067");
    const install = apply(agenda.state, { type: "click-install", cardId: agenda.cardId, destination: { newRemote: true } });
    expect(install.error).toBeUndefined();
    const cardId = installedId(install);
    // Not even the engine's own records, like an `accessed` event, can tie it back to its time in HQ.
    expect(cardId).not.toBe(agenda.cardId);
    expect(JSON.stringify(install.state)).not.toContain(`"${agenda.cardId}"`);
    expect(JSON.stringify(install.events)).not.toContain(`"${agenda.cardId}"`);

    const remoteId = Object.keys(install.state.corp.servers).find((k) => k.startsWith("remote-"))! as ServerId;
    let s = apply(install.state, { type: "click-advance", cardId }).state;
    s = fastForwardToRunnerTurn(s);
    for (const side of ["corp", "runner"] as const) {
      expect(view(s, side).corp.servers[remoteId]!.root).toEqual([cardId]);
    }
    expect(view(s, "runner").cards[cardId]).toMatchObject({ code: null, counters: { advancement: 1 } });
    expect(view(s, "corp").cards[cardId]!.code).toBe("30067");
  });

  it("a player's own cards and public cards keep their ids", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    expect(view(base, "corp").corp.hq).toEqual(base.corp.hq);
    expect(view(base, "corp").corp.rd).toEqual(base.corp.rd);
    expect(view(base, "runner").runner.grip).toEqual(base.runner.grip);
    expect(view(base, "runner").runner.stack).toEqual(base.runner.stack);

    // A Runner card goes from the grip into the rig face up, under the same id, seen by both.
    const program = putInHand(base, "runner", "30007"); // Fermenter
    const installed = apply(program.state, { type: "click-install", cardId: program.cardId });
    expect(installed.state.runner.rig.programs).toEqual([program.cardId]);
    for (const side of ["corp", "runner"] as const) {
      expect(view(installed.state, side).runner.rig.programs).toEqual([program.cardId]);
      expect(view(installed.state, side).cards[program.cardId]!.code).toBe("30007");
    }
  });
});

describe("revealedView", () => {
  const start = newGame(testSetup());

  it("shows the Corp's HQ and R&D to the Runner once the game is over, under the view's slot names", () => {
    const over = { ...start, winner: "runner" as const };
    const hidden = view(over, "runner");
    const revealed = revealedView(over, "runner");
    over.corp.hq.forEach((id, index) => {
      const slot = hidden.corp.hq[index]!;
      expect(hidden.cards[slot]!.code).toBeNull();
      expect(revealed.cards[slot]!.code).toBe(over.cards[id]!.code);
    });
    expect(revealed.cards[revealed.corp.rd[0]!]!.code).toBe(over.cards[over.corp.rd[0]!]!.code);
  });

  it("shows the Runner's grip to the Corp once the game is over", () => {
    const over = { ...start, winner: "corp" as const };
    const revealed = revealedView(over, "corp");
    over.runner.grip.forEach((id, index) => {
      expect(revealed.cards[revealed.runner.grip[index]!]!.code).toBe(over.cards[id]!.code);
    });
  });

  it("hides what view() hides while the game is still going", () => {
    expect(revealedView(start, "runner")).toEqual(view(start, "runner"));
  });
});
