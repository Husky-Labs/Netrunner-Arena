import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { buildIceScenario } from "../helpers/runScenario.js";

describe("30016 Marjanah", () => {
  it("breaks a barrier subroutine for 2 credits without a successful run this turn", () => {
    const { state, iceIds, breakerId, remoteId } = buildIceScenario(["30072"], "30016"); // Palisade, Barrier
    const iceId = iceIds[0]!;
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceId }).state;
    expect(s.runner.madeSuccessfulRunThisTurn).toBe(false);
    // Marjanah's base strength (1) is below Palisade's while protecting this
    // remote (2 printed + 2 static = 4) — pump the gap (+1 each) first.
    s = apply(s, { type: "pump-strength", breakerId, abilityIndex: 0 }).state;
    s = apply(s, { type: "pump-strength", breakerId, abilityIndex: 0 }).state;
    s = apply(s, { type: "pump-strength", breakerId, abilityIndex: 0 }).state;
    const creditsBefore = s.runner.credits;
    const result = apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(creditsBefore - 2);
  });

  it("costs 1 less (1 credit) after a successful run this turn", () => {
    const { state, iceIds, breakerId, remoteId } = buildIceScenario(["30072"], "30016");
    const iceId = iceIds[0]!;
    // Make an unrelated successful run first (a fresh 40-card R&D has no ice).
    let s = apply(state, { type: "run", serverId: "rd" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.runner.madeSuccessfulRunThisTurn).toBe(true);

    s = apply(s, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceId }).state;
    s = apply(s, { type: "pump-strength", breakerId, abilityIndex: 0 }).state;
    s = apply(s, { type: "pump-strength", breakerId, abilityIndex: 0 }).state;
    s = apply(s, { type: "pump-strength", breakerId, abilityIndex: 0 }).state;
    const creditsBefore = s.runner.credits;
    const result = apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(creditsBefore - 1);
  });
});
