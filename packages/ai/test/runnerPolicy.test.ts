import { asCardCode, getCard } from "@netrunner/data";
import {
  allocateInstanceId,
  apply,
  legalActions,
  maxHandSize,
  moveCard,
  newCardInstance,
  seedRng,
  view,
  type GameState,
  type InstanceId,
} from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { chooseGameAction } from "../src/index.js";
import { EASY_RUNNER_GRIP_WANTED, evaluate, evaluateSimple } from "../src/eval.js";
import { runValue } from "../src/policy/runner.js";
import { baselineGame, decidingSide } from "./helpers/testGame.js";

/** The Runner's first turn after a Corp turn spent only on credits, so every server is open. */
function openTableRunnerTurn(): GameState {
  let state = baselineGame();
  for (let i = 0; i < 50 && decidingSide(state) === "corp"; i++) {
    const prompt = state.pendingPrompt;
    state = prompt ? apply(state, { type: "resolve-prompt", optionId: prompt.options[0] as string }).state : apply(state, { type: "click-credit" }).state;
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

describe("Runner policy: running into ice it can't get past (issue #49)", () => {
  /** Whitespace rezzed on HQ, and nothing in the Runner's rig. */
  function whitespaceOnHq(credits: number): GameState {
    const placed = putInGrip(openTableRunnerTurn(), "30074");
    const state = moveCard(placed.state, placed.cardId, { kind: "server-ice", serverId: "hq" });
    const whitespace = { ...state.cards[placed.cardId]!, rezzed: true };
    return { ...state, cards: { ...state.cards, [placed.cardId]: whitespace }, runner: { ...state.runner, credits } };
  }

  it("sees no chance of getting past Whitespace with 6 credits or less and no decoder", () => {
    expect(runValue(whitespaceOnHq(0), "hq")).toBe(-2);
    expect(runValue(whitespaceOnHq(10), "hq")).toBeGreaterThan(-2);
  });

  /** Rezzed Palisade on HQ and R&D, and nothing but non-agendas face up in Archives. */
  function nothingWorthRunning(): GameState {
    let state = openTableRunnerTurn();
    for (const id of state.corp.archivesFaceDown) state = moveCard(state, id, { kind: "archives", faceup: true });
    expect(state.corp.archivesFaceUp.every((id) => getCard(state.cards[id]!.code).typeCode !== "agenda")).toBe(true);
    for (const serverId of ["hq", "rd"] as const) {
      const placed = putInGrip(state, "30072");
      state = moveCard(placed.state, placed.cardId, { kind: "server-ice", serverId });
      state = { ...state, cards: { ...state.cards, [placed.cardId]: { ...state.cards[placed.cardId]!, rezzed: true } } };
    }
    return state;
  }

  it("takes a credit rather than run into Palisade or an Archives with nothing to find", () => {
    const state = nothingWorthRunning();
    const choice = chooseGameAction(state, "runner", legalActions(state, "runner"), "normal", seedRng(5));
    expect(choice.action.type).toBe("click-credit");
  });

  it("plays Creative Commission when broke, rather than clicking for a credit", () => {
    const placed = putInGrip(nothingWorthRunning(), "30020");
    const state: GameState = { ...placed.state, runner: { ...placed.state.runner, credits: 2 } };
    const choice = chooseGameAction(state, "runner", legalActions(state, "runner"), "normal", seedRng(5));
    expect(choice.action).toEqual({ type: "play", cardId: placed.cardId });
  });

  it("Easy plays Creative Commission from a grip it values every card of when broke (issue #61)", () => {
    const placed = putInGrip(nothingWorthRunning(), "30020");
    const grip = [placed.state.runner.grip[0]!, placed.cardId];
    expect(grip).toHaveLength(EASY_RUNNER_GRIP_WANTED);
    const state: GameState = { ...placed.state, runner: { ...placed.state.runner, credits: 2, grip } };
    const choice = chooseGameAction(state, "runner", legalActions(state, "runner"), "easy", seedRng(5));
    expect(choice.action).toEqual({ type: "play", cardId: placed.cardId });
  });
});

describe("Runner policy: hand size (issue #49)", () => {
  /** The Runner's grip holding exactly `codes`. */
  function withGrip(state: GameState, codes: readonly string[]): { state: GameState; ids: InstanceId[] } {
    let next: GameState = { ...state, runner: { ...state.runner, grip: [] } };
    const ids: InstanceId[] = [];
    for (const code of codes) {
      const placed = putInGrip(next, code);
      next = placed.state;
      ids.push(placed.cardId);
    }
    return { state: next, ids };
  }

  it("values no card past hand size, so drawing there gains nothing", () => {
    const state = openTableRunnerTurn();
    const full = withGrip(state, Array(maxHandSize(state.runner)).fill("30028")).state;
    const over = withGrip(state, Array(maxHandSize(state.runner) + 1).fill("30028")).state;
    expect(evaluate(view(over, "runner"), "runner")).toBe(evaluate(view(full, "runner"), "runner"));
  });

  it("discards to hand size keeping economy and a breaker it lacks", () => {
    const state = openTableRunnerTurn();
    // Creative Commission and Sure Gamble twice each, Cleaver and Jailbreak: one card too many.
    const grip = withGrip(state, ["30020", "30030", "30020", "30030", "30006", "30028"]);
    const discarding: GameState = {
      ...grip.state,
      pendingPrompt: { player: "runner", kind: "discard-to-hand-size", options: grip.state.runner.grip, min: 1, max: 1, source: null },
    };
    for (let seed = 1; seed <= 10; seed++) {
      const choice = chooseGameAction(discarding, "runner", legalActions(discarding, "runner"), "hard", seedRng(seed));
      expect(choice.action).toEqual({ type: "resolve-prompt", optionId: grip.ids[5] });
    }
  });
});

describe("Runner policy: an empty grip (issue #61)", () => {
  /** An open table with nothing in the Runner's grip. */
  function emptyGrip(): GameState {
    const state = openTableRunnerTurn();
    return { ...state, runner: { ...state.runner, grip: [] } };
  }

  it("draws before it runs or takes a credit, on every difficulty", () => {
    const state = emptyGrip();
    for (const difficulty of ["easy", "normal", "hard"] as const) {
      for (let seed = 1; seed <= 5; seed++) {
        const choice = chooseGameAction(state, "runner", legalActions(state, "runner"), difficulty, seedRng(seed));
        expect(choice.action.type).toBe("click-draw");
      }
    }
  });

  it("runs a server with no known damage once there's nothing left to draw", () => {
    const state = emptyGrip();
    const noStack: GameState = { ...state, runner: { ...state.runner, stack: [] } };
    const choice = chooseGameAction(noStack, "runner", legalActions(noStack, "runner"), "easy", seedRng(5));
    expect(choice.action.type).toBe("run");
  });

  it("Easy values its first few grip cards and no more", () => {
    const state = emptyGrip();
    const score = (count: number) =>
      evaluateSimple(view({ ...state, runner: { ...state.runner, grip: state.runner.stack.slice(0, count) } }, "runner"), "runner");
    expect(score(1)).toBeGreaterThan(score(0));
    expect(score(EASY_RUNNER_GRIP_WANTED)).toBeGreaterThan(score(EASY_RUNNER_GRIP_WANTED - 1));
    expect(score(EASY_RUNNER_GRIP_WANTED + 1)).toBe(score(EASY_RUNNER_GRIP_WANTED));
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
