import { serialize } from "@netrunner/engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGameStore } from "./store";

const store = () => useGameStore.getState();
const snapshot = () => serialize(store().gameState!);

/** Spends the human's clicks, then answers whatever the end of the turn asks (a discard down to hand size) until the AI has moves to play. */
function endHumanTurn(): void {
  store().endTurn();
  for (let i = 0; i < 10 && store().pendingAiSteps.length === 0; i++) {
    const [action] = store().legalHumanActions();
    if (!action) break;
    store().requestAction(action);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  store().goHome();
  vi.useRealTimers();
});

describe("rewindToTurnStart", () => {
  it("rewinds to the human's own turn while the AI's turn is playing back (Corp seat)", () => {
    store().startGame("corp", "easy", 8008);
    const turnStart = snapshot();
    endHumanTurn();
    vi.advanceTimersByTime(700);
    expect(store().pendingAiSteps.length).toBeGreaterThan(0);

    store().rewindToTurnStart();

    expect(snapshot()).toBe(turnStart);
    expect(store().pendingAiSteps).toEqual([]);
    expect(store().legalHumanActions().length).toBeGreaterThan(0);
  });

  it("rewinds to the human's own turn while the AI's turn is playing back (Runner seat)", () => {
    store().startGame("runner", "easy", 8008);
    store().skipAiPlayback();
    const turnStart = snapshot();
    endHumanTurn();
    vi.advanceTimersByTime(700);
    expect(store().pendingAiSteps.length).toBeGreaterThan(0);

    store().rewindToTurnStart();
    store().skipAiPlayback();

    expect(snapshot()).toBe(turnStart);
    expect(store().legalHumanActions().length).toBeGreaterThan(0);
  });

  it("plays the AI's reply the same way again after a rewind", () => {
    store().startGame("corp", "easy", 8008);
    endHumanTurn();
    store().skipAiPlayback();
    const firstTime = snapshot();

    store().startGame("corp", "easy", 8008);
    endHumanTurn();
    vi.advanceTimersByTime(700);
    store().rewindToTurnStart();
    endHumanTurn();
    store().skipAiPlayback();

    expect(snapshot()).toBe(firstTime);
  });

  it("restarts the AI's first turn when rewound before the human has had one", () => {
    store().startGame("runner", "easy", 8008);
    store().skipAiPlayback();
    const firstRunnerTurn = snapshot();

    store().startGame("runner", "easy", 8008);
    vi.advanceTimersByTime(700);
    store().rewindToTurnStart();

    expect(store().gameState!.turn.turnNumber).toBe(1);
    expect(store().pendingAiSteps.length).toBeGreaterThan(0);
    store().skipAiPlayback();
    expect(snapshot()).toBe(firstRunnerTurn);
  });

  it("gives the human their turn back after the game ends on the AI's turn", () => {
    store().startGame("runner", "easy", 2901);
    for (let i = 0; i < 500 && store().phase === "playing"; i++) {
      store().skipAiPlayback();
      if (store().phase !== "playing") break;
      const actions = store().legalHumanActions();
      const action = actions.find((a) => a.type === "click-credit") ?? actions[0];
      if (!action) break;
      store().requestAction(action);
    }
    expect(store().phase).toBe("gameover");
    expect(store().gameState!.turn.activePlayer).toBe("corp");

    store().rewindToTurnStart();
    store().skipAiPlayback();

    expect(store().phase).toBe("playing");
    expect(store().gameState!.turn.activePlayer).toBe("runner");
    expect(store().legalHumanActions().length).toBeGreaterThan(0);
  });
});
