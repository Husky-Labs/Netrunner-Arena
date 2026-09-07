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

  it("is trashed when the run it was installed for ends, whether or not it was used", () => {
    const { state, remoteId, breakerId } = buildIceScenario(["30073"], "30032");
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "no-rez" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.run).toBeNull();
    expect(s.runner.rig.programs).not.toContain(breakerId);
    expect(s.runner.heap).toContain(breakerId);
  });
});
