import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function install() {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const placed = putInHand(state, "corp", "30042");
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  let s = apply(installed.state, { type: "rez", cardId: placed.cardId }).state;
  const remoteId = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))!;
  s = fastForwardToRunnerTurn(s);
  return { state: s, remoteId };
}

describe("30042 Manegarm Skunkworks", () => {
  it("offers a choice of paying clicks, paying credits, or ending the run when the Runner approaches its server", () => {
    const { state, remoteId } = install();
    const rich = { ...state, runner: { ...state.runner, credits: 20 } };
    const result = apply(rich, { type: "run", serverId: remoteId as never });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt?.kind).toBe("effect-choice");
    const options = result.state.pendingPrompt!.options as { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["decline", "pay-clicks", "pay-credits"]);
  });

  it("does not offer paying credits the Runner cannot afford", () => {
    const { state, remoteId } = install();
    const poor = { ...state, runner: { ...state.runner, credits: 2 } };
    const result = apply(poor, { type: "run", serverId: remoteId as never });
    const options = result.state.pendingPrompt!.options as { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["decline", "pay-clicks"]);
  });

  it("ends the run if the Runner declines", () => {
    const { state, remoteId } = install();
    const result = apply(state, { type: "run", serverId: remoteId as never });
    const resolved = apply(result.state, { type: "resolve-prompt", optionId: "decline" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.run).toBeNull();
  });

  it("continues the run if the Runner pays credits", () => {
    const { state, remoteId } = install();
    const rich = { ...state, runner: { ...state.runner, credits: 20 } };
    const result = apply(rich, { type: "run", serverId: remoteId as never });
    const creditsBefore = result.state.runner.credits;
    const resolved = apply(result.state, { type: "resolve-prompt", optionId: "pay-credits" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.runner.credits).toBe(creditsBefore - 5);
    expect(resolved.state.run).not.toBeNull();
  });
});
