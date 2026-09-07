import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30023 Pantograph (partial: +1mu and the credit gain)", () => {
  it("grants +1 memory unit on install", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30023");
    const muBefore = state.runner.memoryUnits.available;
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.memoryUnits.available).toBe(muBefore + 1);
  });

  it("gains 1 credit when the Corp scores an agenda", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30023");
    let s = apply(state, { type: "click-install", cardId }).state;
    // Cycle to the Corp's turn to score.
    for (let i = 0; i < 50 && !(s.turn.activePlayer === "corp" && !s.pendingPrompt); i++) {
      s = s.pendingPrompt ? apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state : apply(s, { type: "click-credit" }).state;
    }
    const { state: prepared, cardId: agendaId } = installAndPrepareToScore(s, "30067");
    const creditsBefore = prepared.runner.credits;
    const result = apply(prepared, { type: "score", cardId: agendaId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(creditsBefore + 1);
  });
});
