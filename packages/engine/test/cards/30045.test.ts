import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import type { GameState } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { installedId, putInHand, putOnTopOfRD, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function installUrtica() {
  const base = newGame(testSetup());
  const rich = { ...base, corp: { ...base.corp, credits: 20 } };
  const { state: withCard, cardId } = putInHand(rich, "corp", "30045");
  const installed = apply(withCard, { type: "click-install", cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  const remoteId = Object.keys(installed.state.corp.servers).find((id) => id.startsWith("remote-"))! as ServerId;
  return { state: installed.state, cardId: installedId(installed), remoteId };
}

/** Runs the (iceless) remote; the Corp declines to rez Urtica as the Runner approaches, so it's accessed unrezzed. */
function runAndBreach(state: GameState, remoteId: ServerId) {
  let s = apply(state, { type: "run", serverId: remoteId }).state;
  s = apply(s, { type: "continue-movement" }).state;
  expect(s.run?.phase).toBe("approach-server");
  return apply(s, { type: "no-rez" });
}

describe("30045 Urtica Cipher", () => {
  it("deals 2 net damage on access even while unrezzed", () => {
    const { state, cardId, remoteId } = installUrtica();
    expect(state.cards[cardId]!.rezzed).toBe(false);
    const s = fastForwardToRunnerTurn(state);
    const gripBefore = s.runner.grip.length;
    const result = runAndBreach(s, remoteId);
    expect(result.state.runner.grip.length).toBe(gripBefore - 2);
  });

  it("deals 1 extra net damage per hosted advancement counter", () => {
    const installed = installUrtica();
    const { cardId, remoteId } = installed;
    let state = installed.state;
    state = apply(state, { type: "click-advance", cardId }).state;
    state = apply(state, { type: "click-advance", cardId }).state;
    expect(state.cards[cardId]!.counters.advancement).toBe(2);
    const s = fastForwardToRunnerTurn(state);
    const gripBefore = s.runner.grip.length;
    const result = runAndBreach(s, remoteId);
    expect(result.state.runner.grip.length).toBe(gripBefore - 4); // 2 base + 2 counters
  });

  it("can flatline the Runner if the damage exceeds their grip, trashing the whole grip", () => {
    const { state, remoteId } = installUrtica();
    let s = fastForwardToRunnerTurn(state);
    // Empty the grip down to 1 card so 2 net damage flatlines.
    s = { ...s, runner: { ...s.runner, grip: s.runner.grip.slice(0, 1) } };
    const result = runAndBreach(s, remoteId);
    expect(result.state.winner).toBe("corp");
    expect(result.state.runner.grip).toEqual([]);
    expect(result.events.filter((e) => e.kind === "damage-trashed")).toHaveLength(1);
    // One event sums the damage up for the log, ahead of the flatline.
    const kinds = result.events.map((e) => e.kind);
    expect(kinds.indexOf("damage")).toBeGreaterThan(-1);
    expect(kinds.indexOf("damage")).toBeLessThan(kinds.indexOf("flatlined"));
    expect(result.events.find((e) => e.kind === "damage")).toMatchObject({ damageType: "net", amount: 2, sourceCode: "30045" });
  });

  it("does nothing when accessed from R&D, since it isn't installed", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state } = putOnTopOfRD(base, "30045");
    const gripBefore = state.runner.grip.length;
    let s = apply(state, { type: "run", serverId: "rd" }).state;
    const result = apply(s, { type: "continue-movement" });
    s = result.state;
    expect(result.events.some((e) => e.kind === "accessed")).toBe(true);
    expect(s.runner.grip.length).toBe(gripBefore);
    expect(s.winner).toBeNull();
  });
});
