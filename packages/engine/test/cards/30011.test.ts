import { getCard } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function isIcebreaker(code: string): boolean {
  return getCard(code as never).subtypes.includes("Icebreaker");
}

describe("30011 Mutual Favor", () => {
  it("adds a found icebreaker to the grip if no successful run was made this turn", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30011");
    const stackIcebreakersBefore = state.runner.stack.filter((id) => isIcebreaker(state.cards[id]!.code)).length;
    const gripIcebreakersBefore = state.runner.grip.filter((id) => isIcebreaker(state.cards[id]!.code)).length;
    expect(stackIcebreakersBefore).toBeGreaterThan(0); // the default deck round-robins in several

    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    const gripIcebreakersAfter = result.state.runner.grip.filter((id) => isIcebreaker(result.state.cards[id]!.code)).length;
    expect(gripIcebreakersAfter).toBe(gripIcebreakersBefore + 1);
    const stackIcebreakersAfter = result.state.runner.stack.filter((id) => isIcebreaker(result.state.cards[id]!.code)).length;
    expect(stackIcebreakersAfter).toBe(stackIcebreakersBefore - 1);
  });

  it("installs a found icebreaker for free if a successful run was already made this turn", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30011");
    let s = apply(state, { type: "run", serverId: "hq" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.runner.madeSuccessfulRunThisTurn).toBe(true);
    const creditsBefore = s.runner.credits;
    const programsBefore = s.runner.rig.programs.length;

    const result = apply(s, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.rig.programs.length).toBe(programsBefore + 1);
    expect(result.state.runner.credits).toBe(creditsBefore); // free
  });

  it("no-ops if the stack has no icebreaker", () => {
    let state = fastForwardToRunnerTurn(newGame(testSetup()));
    state = { ...state, runner: { ...state.runner, stack: [] } };
    const { state: withCard, cardId } = putInHand(state, "runner", "30011");
    const result = apply(withCard, { type: "play", cardId });
    expect(result.error).toBeUndefined();
  });
});
