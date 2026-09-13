import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { buildIceScenario } from "../helpers/runScenario.js";

function encounter() {
  const { state, iceIds, remoteId } = buildIceScenario(["30039"], "30008");
  let s = apply(state, { type: "run", serverId: remoteId }).state;
  s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
  return { state: s, iceId: iceIds[0]! };
}

describe("30039 Brân 1.0", () => {
  it("the Runner can break its own subroutines by spending a click", () => {
    const { state, iceId } = encounter();
    const clicksBefore = state.runner.clicks;
    const result = apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.clicks).toBe(clicksBefore - 1);
  });

  it("ends the run when left fully unbroken", () => {
    const { state } = encounter();
    const result = apply(state, { type: "continue-encounter" });
    expect(result.error).toBeUndefined();
    expect(result.state.run).toBeNull();
  });

  it("breaking one subroutine still leaves the run ended by the other unbroken ETR", () => {
    const { state, iceId } = encounter();
    let s = apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0 }).state; // breaks sub #0 (the install one)
    s = apply(s, { type: "continue-encounter" }).state;
    expect(s.run).toBeNull(); // subs #1/#2 (both End the run) are still unbroken
  });

  it("offers a separate break for each subroutine, and breaks the one chosen", () => {
    const { state, iceId } = encounter();
    const breaks = legalActions(state, "runner").filter((a) => a.type === "break-subroutines" && a.breakerId === iceId);
    expect(breaks.map((a) => (a.type === "break-subroutines" ? a.subroutineIndices : null))).toEqual([[0], [1], [2]]);

    const result = apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0, subroutineIndices: [1] });
    expect(result.error).toBeUndefined();
    expect(result.state.run?.brokenSubroutines[iceId]).toEqual([1]);
  });

  it("rejects a break naming a subroutine it can't take", () => {
    const { state, iceId } = encounter();
    expect(apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0, subroutineIndices: [0, 1] }).error).toBeDefined();
    expect(apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0, subroutineIndices: [5] }).error).toBeDefined();
  });
});
