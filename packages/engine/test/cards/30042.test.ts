import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame } from "../../src/state/game.js";
import type { GameState } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { finishInstall, installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function install({ rez = true, iceCode }: { rez?: boolean; iceCode?: string } = {}) {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const placed = putInHand(state, "corp", "30042");
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  const manegarmId = installedId(installed);
  let s = installed.state;
  const remoteId = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))! as ServerId;
  if (iceCode) {
    const ice = putInHand(s, "corp", iceCode);
    const iceInstalled = apply(ice.state, { type: "click-install", cardId: ice.cardId, destination: { serverId: remoteId } });
    if (iceInstalled.error) throw new Error(iceInstalled.error.message);
    s = finishInstall(iceInstalled.state);
  }
  if (rez) s = apply(s, { type: "rez", cardId: manegarmId }).state;
  s = fastForwardToRunnerTurn(s);
  return { state: s, remoteId, manegarmId };
}

/** Runs a server with no ice and moves on to approaching it. */
function runToServer(state: GameState, serverId: ServerId) {
  const started = apply(state, { type: "run", serverId });
  return apply(started.state, { type: "continue-movement" });
}

describe("30042 Manegarm Skunkworks", () => {
  it("offers a choice of paying clicks, paying credits, or ending the run when the Runner approaches its server", () => {
    const { state, remoteId } = install();
    const rich = { ...state, runner: { ...state.runner, credits: 20 } };
    const result = runToServer(rich, remoteId);
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt?.kind).toBe("effect-choice");
    const options = result.state.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["decline", "pay-clicks", "pay-credits"]);
  });

  it("does not offer paying credits the Runner cannot afford", () => {
    const { state, remoteId } = install();
    const poor = { ...state, runner: { ...state.runner, credits: 2 } };
    const result = runToServer(poor, remoteId);
    const options = result.state.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["decline", "pay-clicks"]);
  });

  it("ends the run if the Runner declines", () => {
    const { state, remoteId } = install();
    const result = runToServer(state, remoteId);
    const resolved = apply(result.state, { type: "resolve-prompt", optionId: "decline" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.run).toBeNull();
  });

  it("continues the run if the Runner pays credits", () => {
    const { state, remoteId } = install();
    const rich = { ...state, runner: { ...state.runner, credits: 20 } };
    const result = runToServer(rich, remoteId);
    const creditsBefore = result.state.runner.credits;
    const resolved = apply(result.state, { type: "resolve-prompt", optionId: "pay-credits" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.runner.credits).toBe(creditsBefore - 5);
    expect(resolved.state.pendingPrompt?.kind).not.toBe("effect-choice");
  });

  it("does nothing when the run starts, only once the Runner is past the server's ice", () => {
    const { state, remoteId } = install({ iceCode: "30072" }); // Palisade
    let result = apply(state, { type: "run", serverId: remoteId });
    expect(result.state.pendingPrompt).toBeNull();
    expect(result.state.run?.phase).toBe("approach-ice");

    result = apply(result.state, { type: "no-rez" });
    expect(result.state.pendingPrompt).toBeNull();
    result = apply(result.state, { type: "continue-movement" });
    expect(result.state.pendingPrompt?.kind).toBe("effect-choice");
    expect(result.state.pendingPrompt?.player).toBe("runner");
  });

  it("can be rezzed on the Runner's turn, as the Runner approaches its server, and then fires", () => {
    const { state, remoteId, manegarmId } = install({ rez: false });
    const approaching = runToServer(state, remoteId).state;
    expect(approaching.run?.phase).toBe("approach-server");
    expect(approaching.pendingPrompt).toBeNull();
    expect(legalActions(approaching, "corp")).toEqual([{ type: "rez", cardId: manegarmId }, { type: "no-rez" }]);
    expect(legalActions(approaching, "runner")).toEqual([]);

    const rezzed = apply(approaching, { type: "rez", cardId: manegarmId });
    expect(rezzed.error).toBeUndefined();
    expect(rezzed.state.cards[manegarmId]!.rezzed).toBe(true);
    expect(rezzed.state.pendingPrompt?.kind).toBe("effect-choice");
    expect(rezzed.state.pendingPrompt?.player).toBe("runner");
  });

  it("lets the Runner in without firing if the Corp leaves it unrezzed", () => {
    const { state, remoteId } = install({ rez: false });
    const rich = { ...state, runner: { ...state.runner, credits: 20 } };
    const approaching = runToServer(rich, remoteId).state;
    const passed = apply(approaching, { type: "no-rez" });
    expect(passed.error).toBeUndefined();
    // Straight into the breach: the only decision is whether to trash Manegarm.
    expect(passed.state.pendingPrompt?.kind).toBe("access-trash-decision");
  });
});
