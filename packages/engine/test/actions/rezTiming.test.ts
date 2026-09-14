import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame } from "../../src/state/game.js";
import type { GameState } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { view } from "../../src/state/view.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function installInNewRemote(state: GameState, code: string) {
  const { state: withCard, cardId } = putInHand(state, "corp", code);
  const result = apply(withCard, { type: "click-install", cardId, destination: { newRemote: true } });
  if (result.error) throw new Error(`test setup failed: ${result.error.message}`);
  const remoteId = Object.keys(result.state.corp.servers).find((id) => id.startsWith("remote-"))! as ServerId;
  return { state: result.state, cardId: installedId(result), remoteId };
}

describe("when cards can be rezzed", () => {
  it("never rezzes an agenda, which would reveal it", () => {
    const { state, cardId } = installInNewRemote(newGame(testSetup()), "30067"); // Offworld Office
    expect(apply(state, { type: "rez", cardId }).error).toBeDefined();
    expect(legalActions(state, "corp")).not.toContainEqual({ type: "rez", cardId });
    expect(view(state, "runner").cards[cardId]!.code).toBeNull();
  });

  it("doesn't rez an asset on the Runner's turn outside a run", () => {
    const fresh = newGame(testSetup());
    const { state, cardId } = installInNewRemote({ ...fresh, corp: { ...fresh.corp, credits: 10 } }, "30037"); // Nico Campaign
    const runnerTurn = fastForwardToRunnerTurn(state);
    expect(apply(runnerTurn, { type: "rez", cardId }).error).toBeDefined();
  });

  it("lets the Corp rez an asset as the Runner approaches its server, but not while the Runner is still outside", () => {
    const fresh = newGame(testSetup());
    const { state, cardId, remoteId } = installInNewRemote({ ...fresh, corp: { ...fresh.corp, credits: 10 } }, "30037");
    let s = apply(fastForwardToRunnerTurn(state), { type: "run", serverId: remoteId }).state;
    expect(s.run?.phase).toBe("movement");
    expect(apply(s, { type: "rez", cardId }).error).toBeDefined();

    s = apply(s, { type: "continue-movement" }).state;
    expect(s.run?.phase).toBe("approach-server");
    const rezzed = apply(s, { type: "rez", cardId });
    expect(rezzed.error).toBeUndefined();
    expect(rezzed.state.cards[cardId]!.rezzed).toBe(true);
  });

  it("doesn't stop the run to ask when the Corp has nothing it can rez there", () => {
    const fresh = newGame(testSetup());
    const { state, remoteId } = installInNewRemote({ ...fresh, corp: { ...fresh.corp, credits: 10 } }, "30037");
    const broke = fastForwardToRunnerTurn(state);
    let s: GameState = { ...broke, corp: { ...broke.corp, credits: 0 } };
    s = apply(s, { type: "run", serverId: remoteId }).state;
    const result = apply(s, { type: "continue-movement" });
    expect(result.events.some((e) => e.kind === "approached-server")).toBe(true);
    expect(result.state.run?.phase).not.toBe("approach-server");
  });
});
