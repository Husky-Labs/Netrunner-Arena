import { getCard } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { buildIceScenario } from "../helpers/runScenario.js";

describe("30032 Mayfly", () => {
  it("breaks 1 subroutine on any ice type (an AI breaker)", () => {
    const { state, iceIds, breakerId, remoteId } = buildIceScenario(["30073"], "30032"); // Tithe (Sentry) + Mayfly
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    const result = apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.run?.brokenSubroutines[iceIds[0]!]).toContain(0);
  });

  it("is trashed when a run it broke a subroutine in ends, freeing its memory", () => {
    const { state, iceIds, breakerId, remoteId } = buildIceScenario(["30073"], "30032");
    const usedBefore = state.runner.memoryUnits.used;
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    s = apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 }).state;
    s = apply(s, { type: "continue-encounter" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.run).toBeNull();
    expect(s.runner.rig.programs).not.toContain(breakerId);
    expect(s.runner.heap).toContain(breakerId);
    const mayfly = getCard("30032" as never);
    expect(s.runner.memoryUnits.used).toBe(usedBefore - (mayfly.typeCode === "program" ? (mayfly.memoryCost ?? 0) : 0));
  });

  it("stays installed after a run it didn't break anything in", () => {
    const { state, remoteId, breakerId } = buildIceScenario(["30073"], "30032");
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "no-rez" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.run).toBeNull();
    expect(s.runner.rig.programs).toContain(breakerId);
  });
});
