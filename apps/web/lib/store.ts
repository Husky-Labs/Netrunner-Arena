import { chooseGameAction, knownLethalDamage, type Difficulty } from "@netrunner/ai";
import {
  apply,
  decidingSide,
  deserialize,
  legalActions,
  newGame,
  serialize,
  seedRng,
  view,
  type Action,
  type GameEvent,
  type GameState,
  type InstanceId,
  type PlayerView,
  type RngState,
  type ServerId,
  type Side,
} from "@netrunner/engine";
import { create } from "zustand";
import { defaultGameSetup } from "./deck";

export interface LogEntry {
  event: GameEvent;
  turnNumber: number;
  side: Side;
}

interface BotRngs {
  corp: RngState;
  runner: RngState;
}

export type UiPhase = "home" | "playing" | "gameover";

interface GameStore {
  phase: UiPhase;
  humanSide: Side;
  difficulty: Difficulty;
  seed: number;
  gameState: GameState | null;
  log: LogEntry[];
  selectedCardId: InstanceId | null;
  runConfirm: { serverId: ServerId; damage: number } | null;
  warnedLethalThisGame: boolean;
  botRngs: BotRngs;
  turnStartSnapshot: string | null;
  logLengthAtSnapshot: number;

  startGame(humanSide: Side, difficulty: Difficulty, seed: number): void;
  requestAction(action: Action): void;
  confirmPendingRun(): void;
  cancelPendingRun(): void;
  selectCard(id: InstanceId | null): void;
  rewindToTurnStart(): void;
  goHome(): void;

  humanView(): PlayerView | null;
  legalHumanActions(): Action[];
}

/**
 * Runs the AI's turn(s) to completion — i.e. until it's the human's turn to
 * decide, or the game ends. Every candidate decision here is sub-
 * millisecond in practice (see packages/ai/src/sim.ts benchmarks: 200 games
 * in ~6s), so looping synchronously never blocks the UI noticeably.
 */
function runAiUntilHumanTurn(
  state: GameState,
  humanSide: Side,
  difficulty: Difficulty,
  botRngs: BotRngs,
  events: GameEvent[]
): { state: GameState; botRngs: BotRngs } {
  let current = state;
  let rngs = botRngs;
  const MAX_STEPS = 2000;
  for (let i = 0; i < MAX_STEPS && current.winner === null; i++) {
    const side = decidingSide(current);
    if (side === humanSide) break;
    const actions = legalActions(current, side);
    if (actions.length === 0) break; // defensive: should never happen (spec §9.1)
    const botRng = side === "corp" ? rngs.corp : rngs.runner;
    const choice = chooseGameAction(current, side, actions, difficulty, botRng);
    rngs = side === "corp" ? { ...rngs, corp: choice.botRng } : { ...rngs, runner: choice.botRng };
    const result = apply(current, choice.action);
    if (result.error) break; // a bot returning an illegal action is a bug, not something to paper over here
    events.push(...result.events);
    current = result.state;
  }
  return { state: current, botRngs: rngs };
}

function toLogEntries(state: GameState, events: readonly GameEvent[]): LogEntry[] {
  const side = decidingSide(state);
  return events.map((event) => ({ event, turnNumber: state.turn.turnNumber, side }));
}

export const useGameStore = create<GameStore>((set, get) => ({
  phase: "home",
  humanSide: "runner",
  difficulty: "normal",
  seed: 1,
  gameState: null,
  log: [],
  selectedCardId: null,
  runConfirm: null,
  warnedLethalThisGame: false,
  botRngs: { corp: seedRng(1), runner: seedRng(2) },
  turnStartSnapshot: null,
  logLengthAtSnapshot: 0,

  startGame(humanSide, difficulty, seed) {
    const setup = defaultGameSetup(seed);
    const initial = newGame(setup);
    const botRngs: BotRngs = { corp: seedRng(seed * 2 + 1), runner: seedRng(seed * 2 + 2) };
    const events: GameEvent[] = [];
    const { state: afterAi, botRngs: nextRngs } = runAiUntilHumanTurn(initial, humanSide, difficulty, botRngs, events);

    set({
      phase: afterAi.winner !== null ? "gameover" : "playing",
      humanSide,
      difficulty,
      seed,
      gameState: afterAi,
      log: toLogEntries(afterAi, events),
      selectedCardId: null,
      runConfirm: null,
      warnedLethalThisGame: false,
      botRngs: nextRngs,
      turnStartSnapshot: serialize(afterAi),
      logLengthAtSnapshot: events.length,
    });
  },

  requestAction(action) {
    const { gameState, humanSide, difficulty, warnedLethalThisGame } = get();
    if (!gameState) return;

    // Run confirmation (spec §10.3): warn once per game, dismissibly, before
    // a run the engine can see is potentially lethal — but never block it.
    if (action.type === "run" && !warnedLethalThisGame) {
      const gripSize = view(gameState, "runner").runner.grip.length;
      const damage = knownLethalDamage(gameState, action.serverId);
      if (damage >= gripSize && gripSize > 0) {
        set({ runConfirm: { serverId: action.serverId, damage } });
        return;
      }
    }

    applyHumanAction(set, get, action, humanSide, difficulty);
  },

  confirmPendingRun() {
    const { runConfirm, humanSide, difficulty } = get();
    if (!runConfirm) return;
    set({ warnedLethalThisGame: true, runConfirm: null });
    applyHumanAction(set, get, { type: "run", serverId: runConfirm.serverId }, humanSide, difficulty);
  },

  cancelPendingRun() {
    set({ runConfirm: null });
  },

  selectCard(id) {
    set({ selectedCardId: id });
  },

  rewindToTurnStart() {
    const { turnStartSnapshot, logLengthAtSnapshot, log } = get();
    if (!turnStartSnapshot) return;
    const restored = deserialize(turnStartSnapshot);
    set({
      gameState: restored,
      log: log.slice(0, logLengthAtSnapshot),
      selectedCardId: null,
      runConfirm: null,
      phase: restored.winner !== null ? "gameover" : "playing",
    });
  },

  goHome() {
    set({ phase: "home", gameState: null, log: [], selectedCardId: null, runConfirm: null });
  },

  humanView() {
    const { gameState, humanSide } = get();
    return gameState ? view(gameState, humanSide) : null;
  },

  legalHumanActions() {
    const { gameState, humanSide } = get();
    return gameState ? legalActions(gameState, humanSide) : [];
  },
}));

function applyHumanAction(
  set: (partial: Partial<GameStore>) => void,
  get: () => GameStore,
  action: Action,
  humanSide: Side,
  difficulty: Difficulty
): void {
  const { gameState, log, botRngs, turnStartSnapshot, logLengthAtSnapshot } = get();
  if (!gameState) return;
  const result = apply(gameState, action);
  if (result.error) return; // legalActions is authoritative; the UI should never have offered this

  const events = [...result.events];
  const { state: afterAi, botRngs: nextRngs } = runAiUntilHumanTurn(result.state, humanSide, difficulty, botRngs, events);

  const turnChanged = afterAi.turn.turnNumber !== gameState.turn.turnNumber;
  const newLog = [...log, ...toLogEntries(afterAi, events)];

  set({
    gameState: afterAi,
    log: newLog,
    selectedCardId: null,
    botRngs: nextRngs,
    phase: afterAi.winner !== null ? "gameover" : "playing",
    turnStartSnapshot: turnChanged ? serialize(afterAi) : turnStartSnapshot,
    logLengthAtSnapshot: turnChanged ? newLog.length : logLengthAtSnapshot,
  });
}
