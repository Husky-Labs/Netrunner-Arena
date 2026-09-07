import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, putOnTopOfRD, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30052 Tomorrow's Headline", () => {
  it("tags the Runner when scored", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30052");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.tags).toBe(1);
  });

  it("tags the Runner when stolen", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state } = putOnTopOfRD(base, "30052");
    let s = apply(state, { type: "run", serverId: "rd" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.runner.tags).toBe(1);
    expect(s.runner.agendaPoints).toBe(2);
  });
});
