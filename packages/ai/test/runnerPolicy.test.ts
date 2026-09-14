import { asCardCode } from "@netrunner/data";
import { allocateInstanceId, apply, legalActions, newCardInstance, seedRng, type GameState, type InstanceId } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { chooseGameAction } from "../src/index.js";
import { runValue } from "../src/policy/runner.js";
import { baselineGame, decidingSide } from "./helpers/testGame.js";

/** The Runner's first turn after a Corp turn spent only on credits, so every server is open. */
function openTableRunnerTurn(): GameState {
  let state = baselineGame();
  for (let i = 0; i < 50 && decidingSide(state) === "corp"; i++) {
    const prompt = state.pendingPrompt;
    state = prompt
      ? apply(state, { type: "resolve-prompt", optionId: prompt.options[0] as string }).state
      : apply(state, { type: "click-credit" }).state;
  }
  expect(decidingSide(state)).toBe("runner");
  return state;
}

/** Puts a specific card into the Runner's grip. */
function putInGrip(state: GameState, code: string): { state: GameState; cardId: InstanceId } {
  const { id, nextSeq } = allocateInstanceId(state.nextInstanceSeq);
  const card = newCardInstance(id, asCardCode(code), { kind: "grip" });
  return {
    state: { ...state, nextInstanceSeq: nextSeq, cards: { ...state.cards, [id]: card }, runner: { ...state.runner, grip: [...state.runner.grip, id] } },
    cardId: id,
  };
}

describe("Runner policy: running", () => {
  it("runs an open server rather than drawing or taking a credit", () => {
    const state = openTableRunnerTurn();
    const choice = chooseGameAction(state, "runner", legalActions(state, "runner"), "normal", seedRng(5));
    expect(choice.action.type).toBe("run");
  });

  it("values a central it has already run this turn less", () => {
    const state = openTableRunnerTurn();
    const fresh = runValue(state, "rd");
    const alreadyRun: GameState = { ...state, runner: { ...state.runner, ranServersThisTurn: ["rd"] } };
    expect(fresh).toBeGreaterThan(0);
    expect(runValue(alreadyRun, "rd")).toBeLessThan(fresh);
  });

  it("goes into an open server once the run has started, rather than jacking out", () => {
    const state = openTableRunnerTurn();
    const running = apply(state, { type: "run", serverId: "rd" }).state;
    expect(running.run?.phase).toBe("movement");
    const choice = chooseGameAction(running, "runner", legalActions(running, "runner"), "normal", seedRng(5));
    expect(choice.action.type).toBe("continue-movement");
  });
});

describe("Runner policy: installing over full memory", () => {
  it("trashes the program it can best spare to make room, not an icebreaker", () => {
    let state = openTableRunnerTurn();
    state = { ...state, runner: { ...state.runner, clicks: 10, credits: 50 } };
    const rig: InstanceId[] = [];
    // Cleaver, Buzzsaw and Echelon each break a different kind of ice; Fermenter breaks nothing.
    for (const code of ["30006", "30005", "30025", "30007"]) {
      const placed = putInGrip(state, code);
      state = apply(placed.state, { type: "click-install", cardId: placed.cardId }).state;
      rig.push(placed.cardId);
    }
    expect(state.runner.memoryUnits).toEqual({ available: 4, used: 4 });

    const leech = putInGrip(state, "30008");
    state = apply(leech.state, { type: "click-install", cardId: leech.cardId }).state;
    expect(state.pendingPrompt?.kind).toBe("choose-card");
    const choice = chooseGameAction(state, "runner", legalActions(state, "runner"), "normal", seedRng(5));
    expect(choice.action).toEqual({ type: "resolve-prompt", optionId: rig[3] });
  });
});
