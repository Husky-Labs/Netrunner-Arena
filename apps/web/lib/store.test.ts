import { apply, eventField, resolveEffect, serialize, type Effect, type Side } from "@netrunner/engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aiLeadMs } from "./aiPacing";
import { loadSavedGame, type SaveStorage } from "./savedGame";
import { canRewind, startsIcelessRun, useGameStore } from "./store";

const store = () => useGameStore.getState();
const snapshot = () => serialize(store().gameState!);

/** Keeps the human's opening hand, when they're being asked. */
function keepHand(): void {
  if (store().gameState?.pendingPrompt?.kind === "mulligan") store().requestAction({ type: "resolve-prompt", optionId: "keep" });
}

/** Starts a game and plays through both mulligans (the human keeps) to the human's first turn. */
function startGame(side: Side, seed: number): void {
  store().startGame(side, "easy", seed);
  store().skipAiPlayback();
  keepHand();
  store().skipAiPlayback();
}

/** Spends the human's clicks, then answers whatever the end of the turn asks (a discard down to hand size) until the AI has moves to play. */
function endHumanTurn(): void {
  store().endTurn();
  for (let i = 0; i < 10 && store().pendingAiSteps.length === 0; i++) {
    const [action] = store().legalHumanActions();
    if (!action) break;
    store().requestAction(action);
  }
}

/** Plays the Runner seat at `seed`, taking a credit with every click, until the game ends. */
function playRunnerToGameOver(seed: number): void {
  store().startGame("runner", "easy", seed);
  for (let i = 0; i < 500 && store().phase === "playing"; i++) {
    store().skipAiPlayback();
    if (store().phase !== "playing") break;
    const actions = store().legalHumanActions();
    const action = actions.find((a) => a.type === "click-credit") ?? actions[0];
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

describe("mulligans", () => {
  it("asks the human first as Corp, logs the AI's answer, and starts the Corp's turn", () => {
    store().startGame("corp", "easy", 8008);
    expect(store().pendingAiSteps).toEqual([]);
    expect(store().legalHumanActions()).toEqual([
      { type: "resolve-prompt", optionId: "keep" },
      { type: "resolve-prompt", optionId: "mulligan" },
    ]);

    keepHand();
    store().skipAiPlayback();

    const kinds = store().log.map((entry) => `${entry.event.kind}:${String(eventField(entry.event, "side"))}`);
    expect(kinds.slice(0, 2)).toEqual(["hand-kept:corp", expect.stringMatching(/^(hand-kept|mulligan-taken):runner$/)]);
    expect(store().gameState!.turn).toMatchObject({ activePlayer: "corp", turnNumber: 1, phase: "corp-action" });
    expect(store().turnStartSnapshot).toBe(snapshot());
  });

  it("lets the AI Corp answer first when the human is the Runner", () => {
    store().startGame("runner", "easy", 8008);
    expect(store().pendingAiSteps).toHaveLength(1);
    store().skipAiPlayback();
    expect(store().gameState!.pendingPrompt).toMatchObject({ player: "runner", kind: "mulligan" });
    expect(store().log.map((entry) => eventField(entry.event, "side"))).toEqual(["corp"]);
  });
});

describe("rewindToTurnStart", () => {
  it("rewinds to the human's own turn while the AI's turn is playing back (Corp seat)", () => {
    startGame("corp", 8008);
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
    startGame("runner", 8008);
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
    startGame("corp", 8008);
    endHumanTurn();
    store().skipAiPlayback();
    const firstTime = snapshot();

    startGame("corp", 8008);
    endHumanTurn();
    vi.advanceTimersByTime(700);
    store().rewindToTurnStart();
    endHumanTurn();
    store().skipAiPlayback();

    expect(snapshot()).toBe(firstTime);
  });

  it("restarts the game when rewound before the human has had a turn", () => {
    startGame("runner", 8008);
    const firstRunnerTurn = snapshot();

    store().startGame("runner", "easy", 8008);
    store().skipAiPlayback();
    keepHand();
    vi.advanceTimersByTime(700);
    store().rewindToTurnStart();

    expect(store().gameState!.turn.turnNumber).toBe(1);
    expect(store().pendingAiSteps.length).toBeGreaterThan(0);
    store().skipAiPlayback();
    keepHand();
    store().skipAiPlayback();
    expect(snapshot()).toBe(firstRunnerTurn);
  });

  it("gives the human their turn back after the game ends on the AI's turn", () => {
    playRunnerToGameOver(2901);
    expect(store().phase).toBe("gameover");
    expect(store().gameState!.turn.activePlayer).toBe("corp");

    store().rewindToTurnStart();
    store().skipAiPlayback();

    expect(store().phase).toBe("playing");
    expect(store().gameState!.turn.activePlayer).toBe("runner");
    expect(store().legalHumanActions().length).toBeGreaterThan(0);
  });
});

describe("saved game", () => {
  let storage: SaveStorage;
  beforeEach(() => {
    const values = new Map<string, string>();
    storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value), removeItem: (key) => void values.delete(key) };
    vi.stubGlobal("window", { localStorage: storage });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resumes a game left mid-turn exactly where it was", () => {
    startGame("runner", 4004);
    store().requestAction({ type: "click-credit" });
    const before = { state: snapshot(), log: store().log, turnStart: store().turnStartSnapshot };

    const saved = loadSavedGame(storage)!;
    expect(saved).toMatchObject({ humanSide: "runner", difficulty: "easy", seed: 4004, turnNumber: store().gameState!.turn.turnNumber });
    store().goHome();
    expect(loadSavedGame(storage)).toBeNull();

    expect(store().resumeGame(saved)).toBe(true);
    expect(store().phase).toBe("playing");
    expect(snapshot()).toBe(before.state);
    expect(store().log).toEqual(before.log);
    expect(store().turnStartSnapshot).toBe(before.turnStart);
  });

  it("plays the AI's reply the same way after resuming during it", () => {
    startGame("corp", 8008);
    endHumanTurn();
    store().skipAiPlayback();
    const uninterrupted = snapshot();

    startGame("corp", 8008);
    endHumanTurn();
    vi.advanceTimersByTime(700);
    const saved = loadSavedGame(storage)!;
    store().goHome();
    store().resumeGame(saved);
    store().skipAiPlayback();

    expect(snapshot()).toBe(uninterrupted);
  });

  it("is thrown away once the game is over", () => {
    playRunnerToGameOver(2901);
    expect(store().phase).toBe("gameover");
    expect(loadSavedGame(storage)).toBeNull();
  });

  it("won't resume a save the engine can't read", () => {
    startGame("runner", 4004);
    const saved = loadSavedGame(storage)!;
    store().goHome();
    expect(store().resumeGame({ ...saved, state: JSON.stringify({ version: -1 }) })).toBe(false);
    expect(store().phase).toBe("home");
  });
});

describe("canRewind", () => {
  it("is false with no game on", () => {
    expect(store().phase).toBe("home");
    expect(canRewind(store())).toBe(false);
  });

  it("is true while a game is being played, the AI's turn included", () => {
    startGame("corp", 8008);
    expect(canRewind(store())).toBe(true);

    endHumanTurn();
    vi.advanceTimersByTime(700);
    expect(store().pendingAiSteps.length).toBeGreaterThan(0);
    expect(canRewind(store())).toBe(true);
  });

  it("is false once the game is over, so reviewing the table can't take back the result", () => {
    playRunnerToGameOver(2901);
    expect(store().phase).toBe("gameover");
    expect(store().turnStartSnapshot).not.toBeNull();
    expect(canRewind(store())).toBe(false);
  });
});

describe("runs on a server with no ice", () => {
  it("go straight past Movement for the human Runner", () => {
    startGame("runner", 8008);
    const state = store().gameState!;
    const server = (["archives", "rd", "hq"] as const).find((id) => state.corp.servers[id].ice.length === 0)!;
    const started = apply(state, { type: "run", serverId: server }).state;
    expect(started.run?.phase).toBe("movement");
    expect(startsIcelessRun(state, started, "runner")).toBe(true);
    // Movement reached later in a run, after passing ice, isn't skipped.
    expect(startsIcelessRun(started, started, "runner")).toBe(false);

    store().requestAction({ type: "run", serverId: server });
    expect(store().gameState!.run?.phase).not.toBe("movement");
    // Breaching, not accessing: what's there to access depends on how the bot Corp's opening went at this seed.
    expect(store().log.some((entry) => entry.event.kind === "breach-begins" && entry.event.serverId === server)).toBe(true);
  });
});

describe("AI turn playback", () => {
  it("puts up the AI's turn banner and holds its first move for it", () => {
    startGame("corp", 8008);
    endHumanTurn();
    const steps = store().pendingAiSteps.length;
    expect(store().turnBanner).toMatchObject({ side: "runner", holdMs: aiLeadMs(true, "normal") });

    vi.advanceTimersByTime(aiLeadMs(true, "normal") - 1);
    expect(store().pendingAiSteps).toHaveLength(steps);
    vi.advanceTimersByTime(1);
    expect(store().pendingAiSteps).toHaveLength(steps - 1);
  });

  it("captions every move and holds it on screen for its own length before the next", () => {
    // The Corp AI's turn, which starts with clicks rather than a run and its camera.
    startGame("runner", 8008);
    endHumanTurn();
    vi.advanceTimersByTime(aiLeadMs(true, "normal"));
    const reveal = store().aiReveal!;
    expect(store().gameState!.run).toBeNull();
    expect(reveal.label.length).toBeGreaterThan(0);
    const steps = store().pendingAiSteps.length;

    vi.advanceTimersByTime(reveal.holdMs - 1);
    expect(store().pendingAiSteps).toHaveLength(steps);
    vi.advanceTimersByTime(1);
    expect(store().pendingAiSteps).toHaveLength(steps - 1);
    expect(store().aiReveal!.seq).toBeGreaterThan(reveal.seq);
  });

  it("plays slower or faster at the speed picked", () => {
    startGame("corp", 8008);
    store().setAiSpeed("fast");
    endHumanTurn();
    const steps = store().pendingAiSteps.length;
    expect(aiLeadMs(true, "fast")).toBeLessThan(aiLeadMs(true, "normal"));
    vi.advanceTimersByTime(aiLeadMs(true, "fast"));
    expect(store().pendingAiSteps).toHaveLength(steps - 1);
    store().setAiSpeed("normal");
  });

  it("holds the AI's turn banner until the run outcome that ended the human's turn is done", () => {
    startGame("runner", 8008);
    while (store().gameState!.runner.clicks > 1) store().requestAction({ type: "click-credit" });
    store().requestAction({ type: "run", serverId: "hq" });
    for (let i = 0; i < 20 && store().gameState!.run; i++) {
      const actions = store().legalHumanActions();
      // The Corp's decisions mid-run play out on the AI's clock.
      if (actions.length === 0) vi.advanceTimersByTime(5000);
      else store().requestAction(actions.find((a) => a.type === "jack-out") ?? actions[0]!);
    }
    expect(store().log.some((entry) => entry.event.kind === "turn-begins" && entry.event.side === "corp")).toBe(true);
    expect(store().runBeats.map((beat) => beat.kind)).toContain("result");
    expect(store().turnBanner).toBeNull();

    const steps = store().pendingAiSteps.length;
    for (let i = 0; i < 20 && store().runBeats.length > 0; i++) store().advanceRunBeat();
    expect(store().turnBanner).toMatchObject({ side: "corp", holdMs: aiLeadMs(true, "normal") });
    vi.advanceTimersByTime(aiLeadMs(true, "normal") - 1);
    expect(store().pendingAiSteps).toHaveLength(steps);
    vi.advanceTimersByTime(1);
    expect(store().pendingAiSteps).toHaveLength(steps - 1);
  });

  it("recaps the AI's turn once it's over, even skipped, until dismissed", () => {
    startGame("corp", 8008);
    endHumanTurn();
    store().skipAiPlayback();

    expect(store().gameState!.turn.activePlayer).toBe("corp");
    const recap = store().turnRecap!;
    expect(recap.side).toBe("runner");
    expect(recap.lines.length).toBeGreaterThan(0);
    expect(store().turnBanner).toBeNull();

    store().dismissTurnRecap();
    expect(store().turnRecap).toBeNull();
    expect(store().highlightedCardIds).toEqual([]);
  });

  it("doesn't recap once turned off, takes down the one that's up, and recaps again once turned back on", () => {
    startGame("corp", 8008);
    endHumanTurn();
    store().skipAiPlayback();
    expect(store().turnRecap).not.toBeNull();

    store().setShowTurnRecap(false);
    expect(store().turnRecap).toBeNull();
    endHumanTurn();
    store().skipAiPlayback();
    expect(store().gameState!.turn.activePlayer).toBe("corp");
    expect(store().turnRecap).toBeNull();

    store().setShowTurnRecap(true);
    endHumanTurn();
    store().skipAiPlayback();
    expect(store().turnRecap).not.toBeNull();
  });

  it("takes the recap down when the human acts", () => {
    startGame("corp", 8008);
    endHumanTurn();
    store().skipAiPlayback();
    expect(store().turnRecap).not.toBeNull();

    store().requestAction({ type: "click-credit" });
    expect(store().turnRecap).toBeNull();
  });
});

describe("picking hand cards for a prompt", () => {
  /** The human Corp's first turn, with Longevity Serum's "trash any number of cards from HQ" up (or Sprint's "shuffle 2", `count` 2). */
  function chooseFromHq(count: number, optional: boolean): void {
    startGame("corp", 8008);
    const effect: Effect = { kind: "chooseCards", side: "corp", pool: { zone: "hq" }, action: { kind: "trash" }, count, optional, text: "Trash cards from HQ" };
    useGameStore.setState({ gameState: resolveEffect(store().gameState!, effect).state });
  }

  it("only picks a card until the picks are committed, then answers the prompt with each and finishes it", () => {
    chooseFromHq(99, true);
    const before = snapshot();
    const [a, b, c] = store().gameState!.corp.hq;
    store().toggleHandPick(a!);
    store().toggleHandPick(b!);
    store().toggleHandPick(c!);
    store().toggleHandPick(c!); // put back
    expect(snapshot()).toBe(before);
    expect(store().pickedHandCards).toEqual([a, b]);

    store().commitHandPicks();
    const state = store().gameState!;
    expect(state.corp.archivesFaceDown).toEqual(expect.arrayContaining([a, b]));
    expect(state.corp.hq).toContain(c);
    expect(state.pendingPrompt).toBeNull();
    expect(store().pickedHandCards).toEqual([]);
  });

  it("leaves a prompt that must ask again up after committing fewer picks than it takes", () => {
    chooseFromHq(2, false);
    const [a] = store().gameState!.corp.hq;
    store().toggleHandPick(a!);
    store().commitHandPicks();
    expect(store().gameState!.corp.archivesFaceDown).toContain(a);
    expect(store().gameState!.pendingPrompt?.kind).toBe("choose-card");
  });
});
