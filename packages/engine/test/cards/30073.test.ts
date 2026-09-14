import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function installTithe() {
  const base = newGame(testSetup());
  const rich = { ...base, corp: { ...base.corp, credits: 20 } };
  const { state: withCard, cardId } = putInHand(rich, "corp", "30073");
  const installed = apply(withCard, { type: "click-install", cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  const remoteId = Object.keys(installed.state.corp.servers).find((k) => k.startsWith("remote-"))!;
  return { state: fastForwardToRunnerTurn(installed.state), cardId: installedId(installed), remoteId };
}

describe("30073 Tithe", () => {
  it("deals 1 net damage and gains the Corp 1 credit when left fully unbroken", () => {
    const { state, cardId, remoteId } = installTithe();
    let s = apply(state, { type: "run", serverId: remoteId as never }).state;
    s = apply(s, { type: "rez", cardId }).state;
    expect(s.run?.phase).toBe("encounter-ice");
    const gripBefore = s.runner.grip.length;
    const creditsBefore = s.corp.credits;
    s = apply(s, { type: "continue-encounter" }).state;
    expect(s.runner.grip.length).toBe(gripBefore - 1);
    expect(s.corp.credits).toBe(creditsBefore + 1);
  });

  it("has no subroutine effects if the ice is never rezzed", () => {
    const { state, cardId, remoteId } = installTithe();
    void cardId;
    let s = apply(state, { type: "run", serverId: remoteId as never }).state;
    const gripBefore = s.runner.grip.length;
    s = apply(s, { type: "no-rez" }).state;
    expect(s.run?.phase).toBe("movement");
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.run).toBeNull(); // no root card either, so breach completes immediately
    expect(s.runner.grip.length).toBe(gripBefore);
  });
});
