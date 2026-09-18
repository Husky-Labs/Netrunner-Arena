import { asCardCode, getCard } from "@netrunner/data";
import {
  allocateInstanceId,
  apply,
  legalActions,
  moveCard,
  newCardInstance,
  seedRng,
  type Action,
  type GameState,
  type InstallDestination,
  type InstanceId,
  type ServerId,
} from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { chooseGameAction } from "../src/index.js";
import { baselineGame, decidingSide } from "./helpers/testGame.js";

/** Moves a copy of `code` from R&D or HQ into HQ, so the Corp can install it. */
function intoHq(state: GameState, code: string): { state: GameState; cardId: InstanceId } {
  const cardId = [...state.corp.hq, ...state.corp.rd].find((id) => state.cards[id]!.code === code);
  if (!cardId) throw new Error(`no ${code} in the Corp's deck`);
  return { state: moveCard(state, cardId, { kind: "hq" }), cardId };
}

function install(state: GameState, cardId: InstanceId, destination: InstallDestination): GameState {
  return installWithId(state, cardId, destination).state;
}

/** Installs `cardId` and returns the id it's installed under: a Corp card installed facedown from HQ gets a new one (#37). */
function installWithId(state: GameState, cardId: InstanceId, destination: InstallDestination): { state: GameState; cardId: InstanceId } {
  const result = apply(state, { type: "click-install", cardId, destination });
  expect(result.error).toBeUndefined();
  const installed = result.events.filter((e) => e.kind === "installed");
  const last = installed[installed.length - 1];
  return { state: result.state, cardId: (last?.cardId ?? cardId) as InstanceId };
}

describe("Corp policy: installing over cards in a server (CR §8.5.6)", () => {
  it("answers Done when an install asks what to trash in the server", () => {
    const palisade = intoHq(baselineGame(), "30072");
    const tithe = intoHq(palisade.state, "30073");
    let state = install(tithe.state, palisade.cardId, { serverId: "hq" });
    state = install(state, tithe.cardId, { serverId: "hq" });
    expect(state.pendingPrompt?.kind).toBe("choose-card");

    const choice = chooseGameAction(state, "corp", legalActions(state, "corp"), "normal", seedRng(5));
    expect(choice.action).toEqual({ type: "resolve-prompt", optionId: "done" });
  });

  it("won't trash its own agenda to install an asset in its place", () => {
    const offworld = intoHq(baselineGame(), "30067"); // Offworld Office
    const nico = intoHq(offworld.state, "30037"); // Nico Campaign
    const state = install(nico.state, offworld.cardId, { newRemote: true });
    const remoteId = Object.keys(state.corp.servers).find((id) => id.startsWith("remote-")) as ServerId;
    const replace: Action = { type: "click-install", cardId: nico.cardId, destination: { serverId: remoteId } };
    const newRemote: Action = { type: "click-install", cardId: nico.cardId, destination: { newRemote: true } };
    expect(legalActions(state, "corp")).toContainEqual(replace);

    // The evaluator can't tell these apart (a root with a card in it either way), so try several tie-breaks.
    for (let seed = 1; seed <= 10; seed++) {
      expect(chooseGameAction(state, "corp", [replace, newRemote], "hard", seedRng(seed)).action).toEqual(newRemote);
    }
  });

  it("won't trash its own unrezzed asset to install another asset in its place (issue #34)", () => {
    const nico = intoHq(baselineGame(), "30037"); // Nico Campaign
    const whitespace = intoHq(nico.state, "30074"); // Whitespace
    const spinDoctor = intoHq(whitespace.state, "30053"); // Spin Doctor
    const nicoInstall = installWithId(spinDoctor.state, nico.cardId, { newRemote: true });
    let state = nicoInstall.state;
    const remoteId = Object.keys(state.corp.servers).find((id) => id.startsWith("remote-")) as ServerId;
    state = install(state, whitespace.cardId, { serverId: remoteId });
    state = apply(state, { type: "resolve-prompt", optionId: "done" }).state;
    expect(state.cards[nicoInstall.cardId]!.zone).toEqual({ kind: "server-root", serverId: remoteId });
    expect(state.cards[nicoInstall.cardId]!.rezzed).toBe(false);

    const replace: Action = { type: "click-install", cardId: spinDoctor.cardId, destination: { serverId: remoteId } };
    const newRemote: Action = { type: "click-install", cardId: spinDoctor.cardId, destination: { newRemote: true } };
    const actions = legalActions(state, "corp");
    expect(actions).toContainEqual(replace);

    for (const difficulty of ["easy", "normal", "hard"] as const) {
      for (let seed = 1; seed <= 10; seed++) {
        expect(chooseGameAction(state, "corp", [replace, newRemote], difficulty, seedRng(seed)).action).toEqual(newRemote);
        expect(chooseGameAction(state, "corp", actions, difficulty, seedRng(seed)).action).not.toEqual(replace);
      }
    }
  });
});

describe("Corp policy: Send a Message's free rez", () => {
  /** A fresh copy of `code` in HQ. */
  function addToHq(state: GameState, code: string): { state: GameState; cardId: InstanceId } {
    const { id, nextSeq } = allocateInstanceId(state.nextInstanceSeq);
    const cards = { ...state.cards, [id]: newCardInstance(id, asCardCode(code), { kind: "hq" }) };
    return { state: { ...state, nextInstanceSeq: nextSeq, cards, corp: { ...state.corp, hq: [...state.corp.hq, id] } }, cardId: id };
  }

  function newRemoteWith(state: GameState, code: string): { state: GameState; cardId: InstanceId; remoteId: ServerId } {
    const before = new Set(Object.keys(state.corp.servers));
    const added = addToHq(state, code);
    const next = installWithId(added.state, added.cardId, { newRemote: true });
    const remoteId = Object.keys(next.state.corp.servers).find((id) => !before.has(id)) as ServerId;
    return { state: next.state, cardId: next.cardId, remoteId };
  }

  type Placed = { code: string; serverId: ServerId | "asset-remote" };

  /** Send a Message alone in a remote, Nico Campaign in another, and `ice` installed unrezzed; the Corp has no credits. */
  function board(ice: readonly Placed[]): { state: GameState; agendaId: InstanceId; agendaRemote: ServerId; iceIds: InstanceId[] } {
    const agenda = newRemoteWith(baselineGame(), "30069");
    const nico = newRemoteWith(agenda.state, "30037");
    let state = nico.state;
    const iceIds: InstanceId[] = [];
    for (const { code, serverId } of ice) {
      const added = addToHq(state, code);
      state = moveCard(added.state, added.cardId, { kind: "server-ice", serverId: serverId === "asset-remote" ? nico.remoteId : serverId });
      iceIds.push(added.cardId);
    }
    state = { ...state, corp: { ...state.corp, credits: 0, clicks: 3 } };
    return { state, agendaId: agenda.cardId, agendaRemote: agenda.remoteId, iceIds };
  }

  function scored(ice: readonly Placed[]) {
    const built = board(ice);
    const card = built.state.cards[built.agendaId]!;
    const def = getCard(asCardCode("30069"));
    if (def.typeCode !== "agenda") throw new Error("Send a Message is an agenda");
    const advanced: GameState = {
      ...built.state,
      cards: { ...built.state.cards, [built.agendaId]: { ...card, counters: { ...card.counters, advancement: def.advancementCost } } },
    };
    const result = apply(advanced, { type: "score", cardId: built.agendaId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt?.player).toBe("corp");
    return { state: result.state, iceIds: built.iceIds };
  }

  /** The Corp clicks for credits to end its turn, then the Runner runs the agenda's remote until the Corp is asked what to rez. */
  function stolen(ice: readonly Placed[]) {
    const built = board(ice);
    let state = built.state;
    while (state.turn.activePlayer === "corp") {
      const ids = (state.pendingPrompt?.options ?? []).map((o) => (typeof o === "string" ? o : (o as { id: string }).id));
      const result = state.pendingPrompt
        ? apply(state, { type: "resolve-prompt", optionId: ids.includes("done") ? "done" : ids[0]! })
        : apply(state, { type: "click-credit" });
      expect(result.error).toBeUndefined();
      state = result.state;
    }
    let result = apply(state, { type: "run", serverId: built.agendaRemote });
    for (let i = 0; i < 30 && !result.error && result.state.runner.scoreArea.length === 0; i++) {
      state = result.state;
      const side = decidingSide(state);
      const actions = legalActions(state, side);
      const action =
        side === "runner" ? chooseGameAction(state, side, actions, "normal", seedRng(i)).action : (actions.find((a) => a.type === "no-rez") ?? actions[0]!);
      result = apply(state, action);
    }
    expect(result.error).toBeUndefined();
    expect(result.state.runner.scoreArea).toContain(built.agendaId);
    expect(result.state.pendingPrompt?.player).toBe("corp");
    return { state: result.state, iceIds: built.iceIds };
  }

  function corpChoices(state: GameState): string[] {
    return (["easy", "normal", "hard"] as const).flatMap((difficulty) =>
      [1, 2, 3].map((seed) => {
        const action = chooseGameAction(state, "corp", legalActions(state, "corp"), difficulty, seedRng(seed)).action;
        return action.type === "resolve-prompt" ? String(action.optionId) : action.type;
      })
    );
  }

  // Like seed 398628 in the issue: Whitespace on a remote, Brân 1.0 on R&D, no credits.
  const bestIsBran: Placed[] = [
    { code: "30074", serverId: "asset-remote" }, // Whitespace
    { code: "30039", serverId: "rd" }, // Brân 1.0
    { code: "30073", serverId: "hq" }, // Tithe
  ];

  it("rezzes the most valuable ice when the Runner steals it", () => {
    const { state, iceIds } = stolen(bestIsBran);
    expect(new Set(corpChoices(state))).toEqual(new Set([iceIds[1]]));
  });

  it("rezzes the most valuable ice when the Corp scores it", () => {
    const { state, iceIds } = scored(bestIsBran);
    expect(new Set(corpChoices(state))).toEqual(new Set([iceIds[1]]));
  });

  it("prefers the same ice where it protects more: a remote with an asset, then HQ or R&D", () => {
    const palisades: Placed[] = [
      { code: "30072", serverId: "archives" },
      { code: "30072", serverId: "hq" },
      { code: "30072", serverId: "asset-remote" },
    ];
    const all = scored(palisades);
    expect(new Set(corpChoices(all.state))).toEqual(new Set([all.iceIds[2]]));
    const centrals = scored(palisades.slice(0, 2));
    expect(new Set(corpChoices(centrals.state))).toEqual(new Set([centrals.iceIds[1]]));
  });

  it("doesn't decline when its only unrezzed ice is weak (seed 493729 in the issue)", () => {
    const { state, iceIds } = stolen([{ code: "30074", serverId: "asset-remote" }]);
    expect(new Set(corpChoices(state))).toEqual(new Set([iceIds[0]]));
  });
});

describe("Corp policy: clicking for credits over better plays (issue #40)", () => {
  /** A fresh copy of `code` in HQ. */
  function addToHq(state: GameState, code: string): { state: GameState; cardId: InstanceId } {
    const { id, nextSeq } = allocateInstanceId(state.nextInstanceSeq);
    const cards = { ...state.cards, [id]: newCardInstance(id, asCardCode(code), { kind: "hq" }) };
    return { state: { ...state, nextInstanceSeq: nextSeq, cards, corp: { ...state.corp, hq: [...state.corp.hq, id] } }, cardId: id };
  }

  /** A Corp turn with 3 clicks, `credits`, and an HQ of Palisade, Tithe and Whitespace, so drawing isn't wanted. */
  function corpTurn(credits: number): GameState {
    let state = baselineGame();
    for (const id of state.corp.hq) state = moveCard(state, id, { kind: "rd" });
    for (const code of ["30072", "30073", "30074"]) state = addToHq(state, code).state;
    return { ...state, corp: { ...state.corp, clicks: 3, credits } };
  }

  /** What the Corp picks between clicking for credits and `other`, over several tie-break seeds at Normal and Hard. */
  function picks(state: GameState, other: Action): Action["type"][] {
    const legal = legalActions(state, "corp");
    expect(legal).toContainEqual(other);
    const credit: Action = { type: "click-credit" };
    return (["normal", "hard"] as const).flatMap((difficulty) =>
      [1, 2, 3].map((seed) => chooseGameAction(state, "corp", [credit, other], difficulty, seedRng(seed)).action.type)
    );
  }

  it("plays Predictive Planogram, scoring it by the choice it asks for", () => {
    const planogram = addToHq(corpTurn(5), "30056");
    expect(picks(planogram.state, { type: "play", cardId: planogram.cardId })).not.toContain("click-credit");
  });

  it("rezzes an installed Nico Campaign for the credits it loads", () => {
    const nico = addToHq(corpTurn(5), "30037");
    const installed = installWithId(nico.state, nico.cardId, { newRemote: true });
    expect(picks(installed.state, { type: "rez", cardId: installed.cardId })).not.toContain("click-credit");
  });

  it("draws when HQ is empty", () => {
    let state = corpTurn(10);
    for (const id of state.corp.hq) state = moveCard(state, id, { kind: "rd" });
    expect(picks(state, { type: "click-draw" })).not.toContain("click-credit");
  });

  it("trashes a tagged Runner's resource", () => {
    const state = corpTurn(10);
    const resourceId =
      state.runner.grip.find((id) => getCard(state.cards[id]!.code).typeCode === "resource") ??
      [...state.runner.stack].find((id) => getCard(state.cards[id]!.code).typeCode === "resource");
    if (!resourceId) throw new Error("no resource in the Runner's deck");
    const installed = moveCard(state, resourceId, { kind: "rig-resource" });
    const tagged: GameState = { ...installed, runner: { ...installed.runner, tags: 1 } };
    expect(picks(tagged, { type: "click-trash-resource", targetId: resourceId })).not.toContain("click-credit");
  });

  it("stops advancing a trap past a few counters", () => {
    const urtica = addToHq(corpTurn(10), "30045"); // Urtica Cipher
    const installed = installWithId(urtica.state, urtica.cardId, { newRemote: true });
    const card = installed.state.cards[installed.cardId]!;
    const advance: Action = { type: "click-advance", cardId: installed.cardId };
    const withCounters = (n: number): GameState => ({
      ...installed.state,
      cards: { ...installed.state.cards, [installed.cardId]: { ...card, counters: { ...card.counters, advancement: n } } },
    });
    expect(picks(withCounters(1), advance)).not.toContain("click-credit");
    expect(picks(withCounters(3), advance)).not.toContain("click-advance");
  });
});
