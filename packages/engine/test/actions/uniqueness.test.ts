import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { activeUniqueCopy, supersededByActivating } from "../../src/phases/checkpoint.js";
import { newGame, type GameState } from "../../src/state/game.js";
import type { InstanceId, ServerId } from "../../src/state/ids.js";
import { view } from "../../src/state/view.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";

const COOKBOOK = "30009"; // unique resource
const DOCKLANDS_PASS = "30013"; // unique hardware
const LEECH = "30008"; // virus program, not unique
const MANEGARM = "30042"; // unique upgrade
const SPIN_DOCTOR = "30053"; // unique asset
const NICO_CAMPAIGN = "30037"; // asset, not unique
const PENNYSHAVER = "30014"; // console, +1 mu
const PANTOGRAPH = "30023"; // another console, also +1 mu

function runnerTurn(): GameState {
  const state = fastForwardToRunnerTurn(newGame(testSetup()));
  return { ...state, runner: { ...state.runner, credits: 30 } };
}

function runnerInstall(state: GameState, code: string) {
  const placed = putInHand(state, "runner", code);
  const result = apply(placed.state, { type: "click-install", cardId: placed.cardId });
  expect(result.error).toBeUndefined();
  return { state: result.state, events: result.events, cardId: placed.cardId };
}

function corpTurn(): GameState {
  const state = newGame(testSetup());
  return { ...state, corp: { ...state.corp, credits: 30 } };
}

/** Installs `code` in a new remote and rezzes it unless `rez` is false. */
function corpInstall(state: GameState, code: string, rez = true) {
  const placed = putInHand(state, "corp", code);
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
  expect(installed.error).toBeUndefined();
  // Installed facedown from HQ, the card gets a new id (#37).
  const cardId = installedId(installed);
  if (!rez) return { state: installed.state, events: installed.events, cardId };
  const rezzed = apply(installed.state, { type: "rez", cardId });
  expect(rezzed.error).toBeUndefined();
  return { state: rezzed.state, events: rezzed.events, cardId };
}

function trashedIds(events: readonly { kind: string; [key: string]: unknown }[]): InstanceId[] {
  return events.filter((e) => e.kind === "trashed").map((e) => e.cardId as InstanceId);
}

describe("unique cards (CR §10.1.1, §10.3.1d)", () => {
  it("trashes the installed Cookbook when the Runner installs another", () => {
    const first = runnerInstall(runnerTurn(), COOKBOOK);
    const second = runnerInstall(first.state, COOKBOOK);
    expect(second.state.runner.rig.resources).toEqual([second.cardId]);
    expect(second.state.runner.heap).toContain(first.cardId);
    expect(second.events).toContainEqual(expect.objectContaining({ kind: "trashed", cardId: first.cardId, unique: true }));
  });

  it("leaves only one Cookbook to place virus counters", () => {
    const first = runnerInstall(runnerTurn(), COOKBOOK);
    const second = runnerInstall(first.state, COOKBOOK);
    const leech = runnerInstall(second.state, LEECH);
    expect(leech.state.cards[leech.cardId]!.counters.virus).toBe(1);
  });

  it("trashes the installed Docklands Pass when the Runner installs another", () => {
    const first = runnerInstall(runnerTurn(), DOCKLANDS_PASS);
    const second = runnerInstall(first.state, DOCKLANDS_PASS);
    expect(second.state.runner.rig.hardware).toEqual([second.cardId]);
    expect(second.state.runner.heap).toContain(first.cardId);
  });

  it("leaves copies of a card that isn't unique alone", () => {
    const first = runnerInstall(runnerTurn(), LEECH);
    const second = runnerInstall(first.state, LEECH);
    expect(second.state.runner.rig.programs).toEqual([first.cardId, second.cardId]);
    expect(trashedIds(second.events)).toEqual([]);
  });

  it("tells a viewer which installed copy an install would trash", () => {
    const first = runnerInstall(runnerTurn(), COOKBOOK);
    const cookbook = putInHand(first.state, "runner", COOKBOOK);
    expect(activeUniqueCopy(view(cookbook.state, "runner"), cookbook.cardId)).toBe(first.cardId);
    const leech = putInHand(first.state, "runner", LEECH);
    expect(activeUniqueCopy(view(leech.state, "runner"), leech.cardId)).toBeNull();
  });

  it("trashes the rezzed Manegarm Skunkworks when the Corp rezzes another, not when it installs one", () => {
    const first = corpInstall(corpTurn(), MANEGARM);
    const installed = corpInstall(first.state, MANEGARM, false);
    expect(trashedIds(installed.events)).toEqual([]);
    expect(installed.state.cards[first.cardId]!.rezzed).toBe(true);

    const rezzed = apply(installed.state, { type: "rez", cardId: installed.cardId });
    expect(rezzed.error).toBeUndefined();
    expect(trashedIds(rezzed.events)).toEqual([first.cardId]);
    expect(rezzed.state.corp.archivesFaceUp).toContain(first.cardId);
    expect(rezzed.state.cards[installed.cardId]!.rezzed).toBe(true);
    const roots = Object.values(rezzed.state.corp.servers).flatMap((s) => s.root);
    expect(roots).toContain(installed.cardId);
    expect(roots).not.toContain(first.cardId);
  });

  it("trashes the rezzed Spin Doctor when the Corp rezzes another", () => {
    const first = corpInstall(corpTurn(), SPIN_DOCTOR);
    const second = corpInstall(first.state, SPIN_DOCTOR);
    expect(trashedIds(second.events)).toEqual([first.cardId]);
    expect(second.state.corp.archivesFaceUp).toContain(first.cardId);
    expect(second.state.cards[second.cardId]!.rezzed).toBe(true);
  });

  // #80: a second console used to be refused outright ("Limit 1 console per
  // player"), so the Runner could never swap one for another.
  it("swaps consoles: installing a second trashes the first and takes its memory back", () => {
    const start = runnerTurn();
    const base = start.runner.memoryUnits.available;
    const first = runnerInstall(start, PENNYSHAVER);
    expect(first.state.runner.memoryUnits.available).toBe(base + 1);

    const second = runnerInstall(first.state, PANTOGRAPH);
    expect(second.state.runner.rig.hardware).toEqual([second.cardId]);
    expect(second.state.runner.heap).toContain(first.cardId);
    expect(trashedIds(second.events)).toEqual([first.cardId]);
    // The new console's +1 mu replaces the old one's rather than stacking.
    expect(second.state.runner.memoryUnits.available).toBe(base + 1);
  });

  it("tells a viewer which console an install would replace", () => {
    const first = runnerInstall(runnerTurn(), PENNYSHAVER);
    const pantograph = putInHand(first.state, "runner", PANTOGRAPH);
    expect(supersededByActivating(view(pantograph.state, "runner"), pantograph.cardId)).toBe(first.cardId);
    const leech = putInHand(first.state, "runner", LEECH);
    expect(supersededByActivating(view(leech.state, "runner"), leech.cardId)).toBeNull();
  });

  it("leaves two rezzed Nico Campaigns alone", () => {
    const first = corpInstall(corpTurn(), NICO_CAMPAIGN);
    const second = corpInstall(first.state, NICO_CAMPAIGN);
    expect(trashedIds(second.events)).toEqual([]);
    expect(second.state.cards[first.cardId]!.rezzed).toBe(true);
    const remotes = Object.keys(second.state.corp.servers).filter((id) => id.startsWith("remote-")) as ServerId[];
    expect(remotes).toHaveLength(2);
  });
});
