import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function install() {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const placed = putInHand(state, "corp", "30050");
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  let s = apply(installed.state, { type: "rez", cardId: placed.cardId }).state;
  const remoteId = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))!;
  s = fastForwardToRunnerTurn(s);
  return { state: s, remoteId };
}

describe("30050 Anoetic Void", () => {
  it("offers the Corp a real choice when the Runner approaches its server", () => {
    const { state, remoteId } = install();
    const result = apply(state, { type: "run", serverId: remoteId as never });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt?.kind).toBe("effect-choice");
    expect(result.state.pendingPrompt?.player).toBe("corp");
    const options = result.state.pendingPrompt!.options as { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["decline", "pay"]);
  });

  it("does not offer paying if the Corp cannot afford both the credits and the HQ cards", () => {
    const { state, remoteId } = install();
    const poor = { ...state, corp: { ...state.corp, credits: 0 } };
    const result = apply(poor, { type: "run", serverId: remoteId as never });
    const options = result.state.pendingPrompt!.options as { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["decline"]);
  });

  it("pays 2 credits, trashes 2 from HQ, and ends the run when chosen", () => {
    const { state, remoteId } = install();
    const result = apply(state, { type: "run", serverId: remoteId as never });
    const creditsBefore = result.state.corp.credits;
    const hqBefore = result.state.corp.hq.length;
    const resolved = apply(result.state, { type: "resolve-prompt", optionId: "pay" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.corp.credits).toBe(creditsBefore - 2);
    expect(resolved.state.corp.hq.length).toBe(hqBefore - 2);
    expect(resolved.state.run).toBeNull();
  });

  it("continues the run if the Corp declines", () => {
    const { state, remoteId } = install();
    const result = apply(state, { type: "run", serverId: remoteId as never });
    const resolved = apply(result.state, { type: "resolve-prompt", optionId: "decline" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.run).not.toBeNull();
  });
});
