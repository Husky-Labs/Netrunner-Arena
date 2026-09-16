import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { effectiveBreakerStrength, effectiveStrength } from "../../src/phases/run.js";
import { buildIceScenario } from "../helpers/runScenario.js";

describe("30006 Cleaver", () => {
  it("pumps +1 strength for 2 credits, then breaks a barrier's subroutines for 1 credit", () => {
    const { state: setup, iceIds, remoteId, breakerId } = buildIceScenario(["30072"], "30006"); // Palisade: str 2, +2 protecting a remote
    const iceId = iceIds[0]!;
    let s = apply(setup, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceId }).state;
    expect(s.run?.phase).toBe("encounter-ice");
    expect(effectiveStrength(s, iceId)).toBe(4);
    expect(effectiveBreakerStrength(s, breakerId)).toBe(3);

    expect(apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 }).error).toBeDefined(); // too weak

    const credits = s.runner.credits;
    s = apply(s, { type: "pump-strength", breakerId, abilityIndex: 0 }).state;
    expect(effectiveBreakerStrength(s, breakerId)).toBe(4);
    expect(s.runner.credits).toBe(credits - 2);

    const broken = apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(broken.error).toBeUndefined();
    expect(broken.state.runner.credits).toBe(credits - 3);
    expect(broken.state.run?.brokenSubroutines[iceId]).toEqual([0]);
  });

  it("can't break a sentry's subroutines", () => {
    const { state: setup, iceIds, remoteId, breakerId } = buildIceScenario(["30073"], "30006"); // Tithe, a Sentry
    let s = apply(setup, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    expect(s.run?.phase).toBe("encounter-ice");
    expect(apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 }).error).toBeDefined();
  });
});
