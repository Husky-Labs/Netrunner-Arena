import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { buildIceScenario, fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30015 Carmen", () => {
  it("costs its full 5 credits to install without a successful run this turn", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30015");
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(state.runner.credits - 5);
  });

  it("costs 2 less after a successful run this turn", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    let s = apply(base, { type: "run", serverId: "rd" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.runner.madeSuccessfulRunThisTurn).toBe(true);
    const { state: withCard, cardId } = putInHand(s, "runner", "30015");
    const result = apply(withCard, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(withCard.runner.credits - 3);
  });

  it("breaks a sentry subroutine for 1 credit", () => {
    // Tithe is a Sentry with strength 1; Carmen's strength is 2, so no pump needed.
    const { state, iceIds, breakerId, remoteId } = buildIceScenario(["30073"], "30015");
    const iceId = iceIds[0]!;
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceId }).state;
    const creditsBefore = s.runner.credits;
    const result = apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(creditsBefore - 1);
    expect(result.state.run!.brokenSubroutines[iceId]).toEqual([0]);
  });
});
