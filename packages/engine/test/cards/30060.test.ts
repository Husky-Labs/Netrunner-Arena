import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

/** The Runner has Cookbook installed; the Corp is back on its turn with Above the Law ready to score. */
function resourceInstalledAndAgendaReady() {
  const base = fastForwardToRunnerTurn(newGame(testSetup()));
  const { state: withResource, cardId: resourceId } = putInHand(base, "runner", "30009");
  let s = apply(withResource, { type: "click-install", cardId: resourceId }).state;
  for (let i = 0; i < 50 && !(s.turn.activePlayer === "corp" && !s.pendingPrompt); i++) {
    s = s.pendingPrompt
      ? apply(s, { type: "resolve-prompt", optionId: (s.pendingPrompt.options[0] as string | { id: string }) as string }).state
      : apply(s, { type: "click-credit" }).state;
  }
  const { state, cardId } = installAndPrepareToScore(s, "30060");
  return { state, agendaId: cardId, resourceId };
}

describe("30060 Above the Law", () => {
  it("lets the Corp trash an installed resource it chooses when scored", () => {
    const { state, agendaId, resourceId } = resourceInstalledAndAgendaReady();
    const scored = apply(state, { type: "score", cardId: agendaId });
    expect(scored.error).toBeUndefined();
    expect((scored.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual([resourceId, "done"]);
    const result = apply(scored.state, { type: "resolve-prompt", optionId: resourceId }).state;
    expect(result.runner.rig.resources).not.toContain(resourceId);
    expect(result.runner.heap).toContain(resourceId);
  });

  it("can be declined", () => {
    const { state, agendaId, resourceId } = resourceInstalledAndAgendaReady();
    const scored = apply(state, { type: "score", cardId: agendaId }).state;
    const result = apply(scored, { type: "resolve-prompt", optionId: "done" }).state;
    expect(result.runner.rig.resources).toContain(resourceId);
  });

  it("doesn't ask when the Runner has no installed resources", () => {
    const state = newGame(testSetup());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30060");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull();
  });
});
