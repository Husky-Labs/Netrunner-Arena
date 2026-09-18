import {
  apply,
  currentIceId,
  decidingSide,
  deserialize,
  knownIceDamage,
  legalActions,
  newGame,
  seedRng,
  serialize,
  view,
  type Action,
  type GameEvent,
  type GameState,
} from "@netrunner/engine";
import { create } from "zustand";
import { handPickPrompt, handPicks, toggleHandPick } from "./actionMatch";
import { DEFAULT_IDENTITIES, defaultGameSetup } from "./deck";
import { aiPlaybackLabel } from "./labels";
import {
  applyHumanAction,
  commitHumanResult,
  dropHeldTurnRecap,
  pauseRunBeat,
  resetPlayback,
  resumeRunBeat,
  saveProgress,
  showNextRunBeat,
  skipAiPlayback,
  skipSubroutineReveal,
  startAiReply,
  startSubroutineReveal,
  stopPlayback,
} from "./playback";
import { loadAiSpeed, loadShowCardKey, loadShowTurnRecap, saveAiSpeed, saveShowCardKey, saveShowTurnRecap } from "./preferences";
import { runBeatDurationMs } from "./runBeats";
import { clearSavedGame, saveGameSetup, type BotRngs } from "./savedGame";
import type { GameStore, UiPhase } from "./storeTypes";

export type { LogEntry, UiPhase } from "./storeTypes";
export { startsIcelessRun } from "./aiSteps";

/**
 * Whether the ⚙ menu offers Rewind: only while a game is being played. Once
 * it's over, Review the table is for looking, and rewinding would take back
 * the result.
 */
export function canRewind(s: { phase: UiPhase; turnStartSnapshot: string | null }): boolean {
  return s.phase === "playing" && s.turnStartSnapshot !== null;
}

/** The opponent's-turn readout while the AI has moves queued (`aiPlaybackLabel`): its current move, or, when the result on screen is the human's own run's and waits to be dismissed, that. */
export function aiPlaybackStatus(s: GameStore): string {
  const head = s.runBeats[0];
  return aiPlaybackLabel(s.aiReveal?.label ?? null, head !== undefined && runBeatDurationMs(head) === null);
}

/** Nothing picked, hovered, pending or on screen from the game being left: what starting, resuming, rewinding and leaving a game all clear. */
const CLEARED_PLAY: Partial<GameStore> = {
  selectedCardId: null,
  pickedHandCards: [],
  hoveredCardId: null,
  runConfirm: null,
  pendingAiSteps: [],
  highlightedCardIds: [],
  aiReveal: null,
  turnBanner: null,
  turnRecap: null,
  resolvingIceId: null,
  pendingSubroutineReveals: [],
  revealedSubroutineIndices: [],
  runBeats: [],
};

/** No pile viewer or glossary open: for a new game, a resumed one, or the home screen (a rewind keeps them). */
const CLOSED_PANELS: Partial<GameStore> = { openPile: null, glossary: { open: false, entryId: null, opens: 0 } };

function uiPhaseOf(state: GameState): UiPhase {
  return state.winner !== null ? "gameover" : "playing";
}

export const useGameStore = create<GameStore>((set, get) => ({
  phase: "home",
  humanSide: "runner",
  difficulty: "normal",
  seed: 1,
  identities: DEFAULT_IDENTITIES,
  gameState: null,
  log: [],
  gameStartedAt: 0,
  selectedCardId: null,
  pickedHandCards: [],
  hoveredCardId: null,
  hoverAtOnce: false,
  openPile: null,
  glossary: { open: false, entryId: null, opens: 0 },
  showCardKey: loadShowCardKey(),
  targetPreviewId: null,
  targetPreviewTrashes: false,
  runConfirm: null,
  warnedLethalThisGame: false,
  botRngs: { corp: seedRng(1), runner: seedRng(2) },
  turnStartSnapshot: null,
  turnStartBotRngs: { corp: seedRng(1), runner: seedRng(2) },
  logLengthAtSnapshot: 0,
  pendingAiSteps: [],
  highlightedCardIds: [],
  aiReveal: null,
  turnBanner: null,
  turnRecap: null,
  aiSpeed: loadAiSpeed(),
  showTurnRecap: loadShowTurnRecap(),
  resolvingIceId: null,
  pendingSubroutineReveals: [],
  revealedSubroutineIndices: [],
  runBeats: [],
  landedScoreBeatId: null,

  startGame(humanSide, difficulty, seed, identities = get().identities) {
    const initial = newGame(defaultGameSetup(seed, identities));
    const botRngs: BotRngs = { corp: seedRng(seed * 2 + 1), runner: seedRng(seed * 2 + 2) };
    resetPlayback(initial, false, get().aiSpeed);
    set({
      ...CLEARED_PLAY,
      ...CLOSED_PANELS,
      phase: uiPhaseOf(initial),
      humanSide,
      difficulty,
      seed,
      identities,
      gameState: initial,
      log: [],
      gameStartedAt: Date.now(),
      warnedLethalThisGame: false,
      botRngs,
      turnStartSnapshot: serialize(initial),
      turnStartBotRngs: botRngs,
      logLengthAtSnapshot: 0,
    });
    saveGameSetup({ side: humanSide, difficulty, identities });
    saveProgress(get, botRngs);
    startAiReply(set, get, initial, botRngs);
  },

  rematch() {
    const { humanSide, difficulty, seed, identities } = get();
    get().startGame(humanSide, difficulty, seed, identities);
  },

  resumeGame(saved) {
    let restored: GameState;
    try {
      restored = deserialize(saved.state);
    } catch {
      clearSavedGame();
      return false;
    }
    resetPlayback(restored, restored.turn.activePlayer !== saved.humanSide, get().aiSpeed);
    set({
      ...CLEARED_PLAY,
      ...CLOSED_PANELS,
      phase: uiPhaseOf(restored),
      humanSide: saved.humanSide,
      difficulty: saved.difficulty,
      seed: saved.seed,
      identities: saved.identities,
      gameState: restored,
      log: saved.log,
      gameStartedAt: Date.now() - saved.elapsedMs,
      warnedLethalThisGame: saved.warnedLethalThisGame,
      botRngs: saved.botRngs,
      turnStartSnapshot: saved.turnStartSnapshot,
      turnStartBotRngs: saved.turnStartBotRngs,
      logLengthAtSnapshot: saved.logLengthAtSnapshot,
    });
    startAiReply(set, get, restored, saved.botRngs);
    return true;
  },

  requestAction(action) {
    const { gameState, humanSide, difficulty, warnedLethalThisGame } = get();
    if (!gameState) return;

    // Run confirmation (spec §10.3): warn once per game, dismissibly, before
    // a run the engine can see is potentially lethal — but never block it.
    // Flatlining takes more damage than there are cards in the grip.
    if (action.type === "run" && !warnedLethalThisGame) {
      const gripSize = view(gameState, "runner").runner.grip.length;
      const damage = knownIceDamage(view(gameState, "runner"), action.serverId, { exceptBreakable: true });
      if (damage > gripSize) {
        set({ runConfirm: { serverId: action.serverId, damage, gripSize } });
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

  setHoveredCard(id, atOnce = false) {
    set({ hoveredCardId: id, hoverAtOnce: atOnce });
  },

  openGlossary(entryId) {
    set((s) => ({ glossary: { open: true, entryId, opens: s.glossary.opens + 1 } }));
  },

  closeGlossary() {
    set((s) => ({ glossary: { ...s.glossary, open: false, entryId: null } }));
  },

  toggleCardKey() {
    const showCardKey = !get().showCardKey;
    saveShowCardKey(showCardKey);
    set({ showCardKey });
  },

  setAiSpeed(speed) {
    saveAiSpeed(speed);
    set({ aiSpeed: speed });
  },

  dismissTurnRecap() {
    if (get().turnRecap === null) return;
    set({ turnRecap: null, highlightedCardIds: [] });
  },

  setShowTurnRecap(show) {
    saveShowTurnRecap(show);
    set({ showTurnRecap: show });
    if (!show) {
      dropHeldTurnRecap();
      get().dismissTurnRecap();
    }
  },

  setOpenPile(pile) {
    set({ openPile: pile });
  },

  setTargetPreview(id, trashes = false) {
    set({ targetPreviewId: id, targetPreviewTrashes: id !== null && trashes });
  },

  rewindToTurnStart() {
    const { turnStartSnapshot, turnStartBotRngs, logLengthAtSnapshot, log, humanSide } = get();
    if (!turnStartSnapshot) return;
    const restored = deserialize(turnStartSnapshot);
    resetPlayback(restored, restored.turn.activePlayer !== humanSide, get().aiSpeed);
    set({ ...CLEARED_PLAY, gameState: restored, log: log.slice(0, logLengthAtSnapshot), phase: uiPhaseOf(restored) });
    saveProgress(get, turnStartBotRngs);
    // Before the human's first turn the snapshot is the start of the game,
    // which the AI may be the one to play from.
    startAiReply(set, get, restored, turnStartBotRngs);
  },

  goHome() {
    stopPlayback();
    clearSavedGame();
    set({ ...CLEARED_PLAY, ...CLOSED_PANELS, phase: "home", gameState: null, log: [] });
  },

  /** Jump straight to the end of the opponent's turn instead of watching it play out — the board is already correct move-by-move, this just skips the pacing. Skips the run outcomes those steps queue up too. */
  skipAiPlayback() {
    skipAiPlayback(set, get);
  },

  continueEncounter() {
    const { gameState } = get();
    if (!gameState) return;
    const result = apply(gameState, { type: "continue-encounter" });
    if (result.error) return; // legalActions is authoritative; the UI should never have offered this
    startSubroutineReveal(set, get, currentIceId(gameState), result);
  },

  /** Jump straight past the reveal to the fully-resolved state — same relationship to `continueEncounter` as `skipAiPlayback` has to the AI's turn. */
  skipSubroutineReveal() {
    skipSubroutineReveal(set, get);
  },

  advanceRunBeat() {
    showNextRunBeat(set, get);
  },

  pauseRunBeat(id) {
    pauseRunBeat(set, get, id);
  },

  resumeRunBeat(id) {
    resumeRunBeat(set, get, id);
  },

  landScoreBeat(id) {
    set({ landedScoreBeatId: id });
  },

  toggleHandPick(id) {
    const { gameState, humanSide, pickedHandCards } = get();
    if (!gameState) return;
    const humanView = view(gameState, humanSide);
    const pick = handPickPrompt(humanView);
    if (!pick?.cards.has(id)) return;
    set({ pickedHandCards: toggleHandPick(handPicks(humanView, pickedHandCards), id, pick.limit) });
  },

  commitHandPicks() {
    const { gameState, humanSide, difficulty, pickedHandCards } = get();
    if (!gameState) return;
    const humanView = view(gameState, humanSide);
    const pick = handPickPrompt(humanView);
    const chosen = handPicks(humanView, pickedHandCards);
    if (!pick || chosen.length === 0 || (pick.exact && chosen.length !== pick.limit)) return;
    // The engine takes one card per response and asks again for the next.
    const asked = gameState.pendingPrompt!;
    let current = gameState;
    const events: GameEvent[] = [];
    let last: Action = { type: "resolve-prompt", optionId: chosen[0]! };
    for (const id of chosen) {
      const result = apply(current, { type: "resolve-prompt", optionId: id });
      if (result.error) return;
      current = result.state;
      events.push(...result.events);
      last = { type: "resolve-prompt", optionId: id };
    }
    // "Any number" from HQ: the picks are the number, so the same prompt still asking is answered "done".
    const again = current.pendingPrompt;
    if (pick.finishesOnCommit && again && again.kind === asked.kind && again.source === asked.source && again.text === asked.text) {
      const result = apply(current, { type: "resolve-prompt", optionId: "done" });
      if (!result.error) {
        current = result.state;
        events.push(...result.events);
        last = { type: "resolve-prompt", optionId: "done" };
      }
    }
    commitHumanResult(set, get, { state: current, events }, last, humanSide, difficulty);
  },

  endTurn() {
    const { gameState, humanSide, difficulty } = get();
    if (!gameState) return;
    let current = gameState;
    const events: GameEvent[] = [];
    const MAX_CLICKS = 20; // defensive bound — a real turn never has more than a handful of clicks
    for (let i = 0; i < MAX_CLICKS && decidingSide(current) === humanSide; i++) {
      const result = apply(current, { type: "click-credit" });
      if (result.error) break; // no clicks left (or click-credit otherwise not legal) — nothing more to spend
      current = result.state;
      events.push(...result.events);
    }
    if (current === gameState) return; // had nothing to spend — button shouldn't have been shown
    commitHumanResult(set, get, { state: current, events }, { type: "click-credit" }, humanSide, difficulty);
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
