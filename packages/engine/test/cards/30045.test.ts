import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function installUrtica() {
  const base = newGame(testSetup());
  const rich = { ...base, corp: { ...base.corp, credits: 20 } };
  const { state: withCard, cardId } = putInHand(rich, "corp", "30045");
  const installed = apply(withCard, { type: "click-install", cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  const remoteId = Object.keys(installed.state.corp.servers).find((id) => id.startsWith("remote-"))!;
  return { state: installed.state, cardId, remoteId };
}

describe("30045 Urtica Cipher", () => {
  it("deals 2 net damage on access even while unrezzed", () => {
    const { state, cardId, remoteId } = installUrtica();
    expect(state.cards[cardId]!.rezzed).toBe(false);
    let s = fastForwardToRunnerTurn(state);
    const gripBefore = s.runner.grip.length;
    s = apply(s, { type: "run", serverId: remoteId as never }).state;
    s = apply(s, { type: "continue-movement" }).state; // no ice -> straight to breach
    expect(s.runner.grip.length).toBe(gripBefore - 2);
  });

  it("deals 1 extra net damage per hosted advancement counter", () => {
    const installed = installUrtica();
    const { cardId, remoteId } = installed;
    let state = installed.state;
    state = apply(state, { type: "click-advance", cardId }).state;
    state = apply(state, { type: "click-advance", cardId }).state;
    expect(state.cards[cardId]!.counters.advancement).toBe(2);
    let s = fastForwardToRunnerTurn(state);
    const gripBefore = s.runner.grip.length;
    s = apply(s, { type: "run", serverId: remoteId as never }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.runner.grip.length).toBe(gripBefore - 4); // 2 base + 2 counters
  });

  it("can flatline the Runner if the damage exceeds their grip", () => {
    const { state, cardId, remoteId } = installUrtica();
    let s = fastForwardToRunnerTurn(state);
    // Empty the grip down to 1 card so 2 net damage flatlines.
    s = { ...s, runner: { ...s.runner, grip: s.runner.grip.slice(0, 1) } };
    void cardId;
    s = apply(s, { type: "run", serverId: remoteId as never }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.winner).toBe("corp");
  });
});
