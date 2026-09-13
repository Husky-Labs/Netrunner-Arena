import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, putOnTopOfRD, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function withRene() {
  const setup = testSetup();
  return { ...setup, runner: { ...setup.runner, identityCode: asCardCode("30001") } };
}

describe("30001 René \"Loup\" Arcemont: Party Animal", () => {
  it("the first trash-on-access each turn gains 1 credit and draws 1 card", () => {
    let state = fastForwardToRunnerTurn(newGame(withRene()));
    state = { ...state, runner: { ...state.runner, credits: 10 } };
    const placed = putOnTopOfRD(state, "30037"); // Nico Campaign, trash cost 2
    state = placed.state;
    const creditsBefore = state.runner.credits;
    const gripBefore = state.runner.grip.length;

    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    expect(state.pendingPrompt?.kind).toBe("access-trash-decision");
    const result = apply(state, { type: "resolve-prompt", optionId: "trash" });
    expect(result.error).toBeUndefined();
    state = result.state;

    // Paid 2 to trash, then René's trigger gained 1 and drew 1: net -1 credit, +1 grip.
    expect(state.runner.credits).toBe(creditsBefore - 2 + 1);
    expect(state.runner.grip.length).toBe(gripBefore + 1);
  });

  it("doesn't trigger when the Runner trashes one of their own cards", () => {
    let state = fastForwardToRunnerTurn(newGame(withRene()));
    const fermenter = putInHand(state, "runner", "30007"); // "click, trash: gain 2 credits per virus counter"
    state = apply(fermenter.state, { type: "click-install", cardId: fermenter.cardId }).state;
    const gripBefore = state.runner.grip.length;
    const result = apply(state, { type: "use-ability", cardId: fermenter.cardId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.heap).toContain(fermenter.cardId);
    expect(result.state.runner.grip.length).toBe(gripBefore);
    expect(result.state.cards[result.state.runner.identity]!.flags["usedTrigger:trashed"]).toBeUndefined();
  });

  it("does not trigger a second time in the same turn (once per turn)", () => {
    let state = fastForwardToRunnerTurn(newGame(withRene()));
    state = { ...state, runner: { ...state.runner, credits: 20, clicks: 4 } };
    const first = putOnTopOfRD(state, "30037");
    state = first.state;
    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    state = apply(state, { type: "resolve-prompt", optionId: "trash" }).state;

    const second = putOnTopOfRD(state, "30037");
    state = second.state;
    const creditsBefore = state.runner.credits;
    const gripBefore = state.runner.grip.length;
    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    state = apply(state, { type: "resolve-prompt", optionId: "trash" }).state;

    // Paid 2 to trash again, but no bonus this time — already used this turn.
    expect(state.runner.credits).toBe(creditsBefore - 2);
    expect(state.runner.grip.length).toBe(gripBefore);
  });

  it("resets and can trigger again on the Runner's next turn", () => {
    let state = fastForwardToRunnerTurn(newGame(withRene()));
    state = { ...state, runner: { ...state.runner, credits: 20 } };
    const first = putOnTopOfRD(state, "30037");
    state = first.state;
    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    state = apply(state, { type: "resolve-prompt", optionId: "trash" }).state;
    expect(state.cards[state.runner.identity]!.flags["usedTrigger:trashed"]).toBe(true);

    // Burn remaining clicks to end the Runner's turn, then the Corp's, back to the Runner.
    for (let i = 0; i < 50 && !(state.turn.activePlayer === "corp" && !state.pendingPrompt); i++) {
      if (state.pendingPrompt) {
        state = apply(state, { type: "resolve-prompt", optionId: state.pendingPrompt.options[0] as string }).state;
      } else {
        state = apply(state, { type: "click-credit" }).state;
      }
    }
    for (let i = 0; i < 50 && !(state.turn.activePlayer === "runner" && !state.pendingPrompt); i++) {
      if (state.pendingPrompt) {
        state = apply(state, { type: "resolve-prompt", optionId: state.pendingPrompt.options[0] as string }).state;
      } else {
        state = apply(state, { type: "click-credit" }).state;
      }
    }

    expect(state.turn.activePlayer).toBe("runner");
    expect(state.cards[state.runner.identity]!.flags["usedTrigger:trashed"]).toBeUndefined();
  });
});
