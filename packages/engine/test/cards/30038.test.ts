import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { buildIceScenario } from "../helpers/runScenario.js";

function encounter() {
  // Use a program with no useful breakAbility against Ansel — the Runner
  // must rely on Ansel's own bioroid self-break instead.
  const { state, iceIds, remoteId } = buildIceScenario(["30038"], "30008");
  let s = apply(state, { type: "run", serverId: remoteId }).state;
  s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
  return { state: s, iceId: iceIds[0]! };
}

describe("30038 Ansel 1.0", () => {
  it("the Runner can break its own subroutines by spending a click, without any installed icebreaker", () => {
    const { state, iceId } = encounter();
    const clicksBefore = state.runner.clicks;
    const result = apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.clicks).toBe(clicksBefore - 1);
    expect(result.state.run?.brokenSubroutines[iceId]).toContain(0);
  });

  it("cannot be used by a card that is not the ice currently being encountered", () => {
    const { state } = encounter();
    const breakerId = state.runner.rig.programs[0]!; // Leech, not Ansel
    const result = apply(state, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(result.error).toBeDefined();
  });

  it("trashes an installed Runner card when its first subroutine resolves unbroken", () => {
    const { state } = encounter();
    const programsBefore = state.runner.rig.programs.length;
    const result = apply(state, { type: "continue-encounter" });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.rig.programs.length).toBe(programsBefore - 1);
  });

  it("prevents stealing or trashing Corp cards for the rest of the run when its third subroutine resolves", () => {
    const { state, iceId } = encounter();
    // Break only the first subroutine, leave the rest unbroken.
    let s = apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0 }).state;
    s = apply(s, { type: "continue-encounter" }).state;
    expect(s.run?.cannotStealOrTrashThisRun).toBe(true);
  });
});
