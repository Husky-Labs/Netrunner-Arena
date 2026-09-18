import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import type { GameState } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { moveCard } from "../../src/state/zones.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function install() {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const placed = putInHand(state, "corp", "30050");
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  let s = apply(installed.state, { type: "rez", cardId: installedId(installed) }).state;
  const remoteId = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))! as ServerId;
  s = fastForwardToRunnerTurn(s);
  return { state: s, remoteId };
}

/** Runs a server with no ice and moves on to approaching it. */
function runToServer(state: GameState, serverId: ServerId) {
  const started = apply(state, { type: "run", serverId });
  return apply(started.state, { type: "continue-movement" });
}

describe("30050 Anoetic Void", () => {
  it("offers the Corp a real choice when the Runner approaches its server", () => {
    const { state, remoteId } = install();
    const started = apply(state, { type: "run", serverId: remoteId });
    expect(started.state.pendingPrompt).toBeNull(); // not when the run starts
    const result = apply(started.state, { type: "continue-movement" });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt?.kind).toBe("effect-choice");
    expect(result.state.pendingPrompt?.player).toBe("corp");
    const options = result.state.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["decline", "pay"]);
  });

  it("doesn't ask when the Corp can't pay both the credits and the HQ cards, and the run goes on", () => {
    const { state, remoteId } = install();
    const poor = { ...state, corp: { ...state.corp, credits: 0 } };
    const oneCardInHq = state.corp.hq.slice(1).reduce((s, id) => moveCard(s, id, { kind: "archives", faceup: false }), state);
    expect(oneCardInHq.corp.hq).toHaveLength(1);
    for (const s of [poor, oneCardInHq]) {
      const result = runToServer(s, remoteId);
      expect(result.error).toBeUndefined();
      expect(result.state.pendingPrompt?.player).not.toBe("corp");
      expect(result.events.some((e) => e.kind === "breach-begins")).toBe(true);
    }
  });

  it("pays 2 credits, trashes the 2 HQ cards the Corp chooses, and ends the run", () => {
    const { state, remoteId } = install();
    const result = runToServer(state, remoteId);
    const creditsBefore = result.state.corp.credits;
    const hqBefore = result.state.corp.hq.length;
    const facedownBefore = result.state.corp.archivesFaceDown.length;
    let s = apply(result.state, { type: "resolve-prompt", optionId: "pay" }).state;
    expect(s.corp.credits).toBe(creditsBefore - 2);
    for (let i = 0; i < 2; i++) {
      expect(s.pendingPrompt?.kind).toBe("choose-card");
      expect(s.run).not.toBeNull(); // the run only ends once both are chosen
      s = apply(s, { type: "resolve-prompt", optionId: (s.pendingPrompt!.options as readonly { id: string }[])[0]!.id }).state;
    }
    expect(s.corp.hq.length).toBe(hqBefore - 2);
    expect(s.corp.archivesFaceDown.length).toBe(facedownBefore + 2); // unseen cards from HQ stay facedown
    expect(s.run).toBeNull();
  });

  it("continues the run if the Corp declines", () => {
    const { state, remoteId } = install();
    const result = runToServer(state, remoteId);
    const resolved = apply(result.state, { type: "resolve-prompt", optionId: "decline" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.events.some((e) => e.kind === "breach-begins")).toBe(true);
  });
});
