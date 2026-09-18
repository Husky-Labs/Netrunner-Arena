import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import type { GameState } from "../../src/state/game.js";
import { buildIceScenario } from "../helpers/runScenario.js";
import { promptOptionIds } from "../helpers/testGame.js";

/** Encountering a rezzed Karunā with a padded grip. */
function encounterKaruna(gripSize = 6): GameState {
  const { state, iceIds, remoteId } = buildIceScenario(["30047"], "30008");
  let s = state;
  while (s.runner.grip.length < gripSize && s.runner.clicks > 1) s = apply(s, { type: "click-draw" }).state;
  s = { ...s, runner: { ...s.runner, grip: s.runner.grip.slice(0, gripSize) } };
  s = apply(s, { type: "run", serverId: remoteId }).state;
  return apply(s, { type: "rez", cardId: iceIds[0]! }).state;
}

describe("30047 Karunā", () => {
  it("offers the Runner a jack-out between its two subroutines", () => {
    const s = encounterKaruna();
    const gripBefore = s.runner.grip.length;
    const result = apply(s, { type: "continue-encounter" });
    expect(gripBefore - result.state.runner.grip.length).toBe(2);
    expect(result.state.pendingPrompt?.kind).toBe("effect-choice-subroutine");
    expect(result.state.pendingPrompt?.player).toBe("runner");
    expect(promptOptionIds(result.state)).toEqual(["jack-out", "stay"]);
  });

  it("deals 4 total net damage if the Runner stays in", () => {
    const s = encounterKaruna();
    const gripBefore = s.runner.grip.length;
    let result = apply(s, { type: "continue-encounter" });
    result = apply(result.state, { type: "resolve-prompt", optionId: "stay" });
    expect(result.error).toBeUndefined();
    expect(gripBefore - result.state.runner.grip.length).toBe(4);
    expect(result.state.run?.phase).toBe("movement");
  });

  it("ends the run after only 2 damage if the Runner jacks out", () => {
    const s = encounterKaruna();
    const gripBefore = s.runner.grip.length;
    let result = apply(s, { type: "continue-encounter" });
    result = apply(result.state, { type: "resolve-prompt", optionId: "jack-out" });
    expect(result.error).toBeUndefined();
    expect(gripBefore - result.state.runner.grip.length).toBe(2);
    expect(result.state.run).toBeNull();
    expect(result.events.some((e) => e.kind === "run-complete" && e.successful === false)).toBe(true);
  });

  it("stops at a flatline: no jack-out offer and no second subroutine", () => {
    const s = encounterKaruna(1);
    const result = apply(s, { type: "continue-encounter" });
    expect(result.state.winner).toBe("corp");
    expect(result.state.pendingPrompt).toBeNull();
    expect(result.events.filter((e) => e.kind === "subroutine-resolved")).toHaveLength(1);
  });
});
