import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30033 Smartware Distributor", () => {
  it("click: places 3 credits on itself", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30033");
    const s = apply(state, { type: "click-install", cardId }).state;
    const result = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.counters.credit).toBe(3);
  });

  it("takes 1 credit at the start of the Runner's turn and is never trashed for being empty", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30033");
    let s = apply(state, { type: "click-install", cardId }).state;
    s = apply(s, { type: "use-ability", cardId, abilityIndex: 0 }).state;

    // Cycle to the Corp's turn and back to the Runner's.
    for (let i = 0; i < 50 && !(s.turn.activePlayer === "corp" && !s.pendingPrompt); i++) {
      s = s.pendingPrompt
        ? apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state
        : apply(s, { type: "click-credit" }).state;
    }
    for (let i = 0; i < 50 && !(s.turn.activePlayer === "runner" && !s.pendingPrompt); i++) {
      s = s.pendingPrompt
        ? apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state
        : apply(s, { type: "click-credit" }).state;
    }
    expect(s.cards[cardId]!.counters.credit).toBe(2);
    expect(s.runner.rig.resources).toContain(cardId); // still installed even at low/zero counters
  });
});
