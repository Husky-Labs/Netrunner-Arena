import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { buildIceScenario } from "../helpers/runScenario.js";
import { promptOptionIds } from "../helpers/testGame.js";

function encounterBallista() {
  const { state, iceIds, remoteId } = buildIceScenario(["30062"], "30008");
  let s = apply(state, { type: "run", serverId: remoteId }).state;
  s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
  expect(s.run?.phase).toBe("encounter-ice");
  return s;
}

describe("30062 Ballista", () => {
  it("presents a genuine Corp choice when left unbroken, not an auto-resolved effect", () => {
    const s = apply(encounterBallista(), { type: "continue-encounter" });
    expect(s.error).toBeUndefined();
    expect(s.state.pendingPrompt?.kind).toBe("effect-choice-subroutine");
    expect(s.state.pendingPrompt?.player).toBe("corp");
    expect(s.state.run?.phase).toBe("encounter-ice"); // still mid-encounter until the Corp answers
    const options = s.state.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["end-run", "trash-program"]);
  });

  it("trashes the program the Corp chooses when it picks that option, then returns to Movement", () => {
    const encountered = encounterBallista();
    const programId = encountered.runner.rig.programs[0]!;
    const afterContinue = apply(encountered, { type: "continue-encounter" }).state;
    const chose = apply(afterContinue, { type: "resolve-prompt", optionId: "trash-program" });
    expect(chose.error).toBeUndefined();
    expect(chose.state.pendingPrompt?.kind).toBe("choose-card-subroutine");
    expect(promptOptionIds(chose.state)).toEqual([programId]);

    const resolved = apply(chose.state, { type: "resolve-prompt", optionId: programId });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.runner.rig.programs.length).toBe(0);
    expect(resolved.state.run?.phase).toBe("movement");
  });

  it("ends the run when the Corp chooses that option instead", () => {
    const encountered = encounterBallista();
    const afterContinue = apply(encountered, { type: "continue-encounter" }).state;
    const resolved = apply(afterContinue, { type: "resolve-prompt", optionId: "end-run" });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.runner.rig.programs.length).toBe(1); // untouched
    expect(resolved.state.run).toBeNull(); // run-ends resolved all the way through by finalize()
  });
});
