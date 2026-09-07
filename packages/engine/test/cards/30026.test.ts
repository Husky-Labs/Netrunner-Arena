import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { effectiveBreakerStrength } from "../../src/phases/run.js";
import { buildIceScenario } from "../helpers/runScenario.js";

describe("30026 Unity", () => {
  it("pumps by X strength, X = number of installed icebreakers (including itself)", () => {
    const { state, iceIds, breakerId, remoteId } = buildIceScenario(["30073"], "30026"); // Tithe (irrelevant here) + Unity
    const before = effectiveBreakerStrength(state, breakerId);
    // Pump strength is only legal mid-encounter.
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    s = apply(s, { type: "pump-strength", breakerId, abilityIndex: 0 }).state;
    expect(effectiveBreakerStrength(s, breakerId)).toBe(before + 1); // +1 for itself, the only installed icebreaker
  });
});
