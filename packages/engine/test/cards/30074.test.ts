import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function installWhitespace() {
  const base = newGame(testSetup());
  const rich = { ...base, corp: { ...base.corp, credits: 20 } };
  const { state: withCard, cardId } = putInHand(rich, "corp", "30074");
  const installed = apply(withCard, { type: "click-install", cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  const remoteId = Object.keys(installed.state.corp.servers).find((k) => k.startsWith("remote-"))!;
  return { state: fastForwardToRunnerTurn(installed.state), cardId: installedId(installed), remoteId };
}

describe("30074 Whitespace", () => {
  it("takes 3 credits from the Runner and ends the run if they're left with 6 or fewer", () => {
    const { state, cardId, remoteId } = installWhitespace();
    let s = { ...state, runner: { ...state.runner, credits: 8 } };
    s = apply(s, { type: "run", serverId: remoteId as never }).state;
    s = apply(s, { type: "rez", cardId }).state;
    s = apply(s, { type: "continue-encounter" }).state;
    // 8 - 3 = 5, which is <= 6 -> the second subroutine ends the run.
    expect(s.run).toBeNull();
  });

  it("does not end the run if the Runner still has more than 6 credits after losing 3", () => {
    const { state, cardId, remoteId } = installWhitespace();
    let s = { ...state, runner: { ...state.runner, credits: 20 } };
    s = apply(s, { type: "run", serverId: remoteId as never }).state;
    s = apply(s, { type: "rez", cardId }).state;
    s = apply(s, { type: "continue-encounter" }).state;
    expect(s.runner.credits).toBe(17);
    expect(s.run?.phase).toBe("movement");
  });
});
