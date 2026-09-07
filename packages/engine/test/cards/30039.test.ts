import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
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
});
