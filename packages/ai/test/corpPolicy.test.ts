import {
  apply,
  legalActions,
  moveCard,
  seedRng,
  type Action,
  type GameState,
  type InstallDestination,
  type InstanceId,
  type ServerId,
} from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { chooseGameAction } from "../src/index.js";
import { baselineGame } from "./helpers/testGame.js";

/** Moves a copy of `code` from R&D or HQ into HQ, so the Corp can install it. */
function intoHq(state: GameState, code: string): { state: GameState; cardId: InstanceId } {
  const cardId = [...state.corp.hq, ...state.corp.rd].find((id) => state.cards[id]!.code === code);
  if (!cardId) throw new Error(`no ${code} in the Corp's deck`);
  return { state: moveCard(state, cardId, { kind: "hq" }), cardId };
}

function install(state: GameState, cardId: InstanceId, destination: InstallDestination): GameState {
  const result = apply(state, { type: "click-install", cardId, destination });
  expect(result.error).toBeUndefined();
  return result.state;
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
    let state = install(spinDoctor.state, nico.cardId, { newRemote: true });
    const remoteId = Object.keys(state.corp.servers).find((id) => id.startsWith("remote-")) as ServerId;
    state = install(state, whitespace.cardId, { serverId: remoteId });
    state = apply(state, { type: "resolve-prompt", optionId: "done" }).state;
    expect(state.cards[nico.cardId]!.zone).toEqual({ kind: "server-root", serverId: remoteId });
    expect(state.cards[nico.cardId]!.rezzed).toBe(false);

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
