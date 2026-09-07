import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { buildIceScenario } from "../helpers/runScenario.js";

describe("30005 Buzzsaw", () => {
  it("breaks up to 2 code gate subroutines for 1 credit", () => {
    // Whitespace is a Code Gate with 2 subroutines.
    const { state, iceIds, breakerId, remoteId } = buildIceScenario(["30074"], "30005");
    const iceId = iceIds[0]!;
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceId }).state;
    const creditsBefore = s.runner.credits;
    const result = apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(creditsBefore - 1);
    expect(result.state.run!.brokenSubroutines[iceId]).toEqual([0, 1]);
  });

  it("cannot break a non-code-gate ice's subroutines", () => {
    const { state, iceIds, breakerId, remoteId } = buildIceScenario(["30073"], "30005"); // Tithe is a Sentry
    const iceId = iceIds[0]!;
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceId }).state;
    const result = apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(result.error).toBeDefined();
  });
});
