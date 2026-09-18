import type { Difficulty } from "@netrunner/ai";
import type { Action, GameEvent, GameState, InstanceId, PlayerView, ServerId, Side } from "@netrunner/engine";
import type { AiSpeed } from "./aiPacing";
import type { IdentityChoice } from "./deck";
import type { GlossaryId } from "./glossary";
import type { LogEvent } from "./logEvent";
import type { DiscardPile } from "./piles";
import type { RunBeat } from "./runBeats";
import type { BotRngs, SavedGame } from "./savedGame";

// The game store's shape (`useGameStore` in lib/store.ts), shared by the modules that act on it.

export interface LogEntry {
  event: LogEvent;
  turnNumber: number;
  side: Side;
  /** Wall-clock milliseconds from the start of the game to when this event was logged. A rewind keeps the entries before it and their times. */
  elapsedMs: number;
}

/** One AI action, already resolved — the action taken, the state right after it, the events it produced, and the bots' RNGs after it. Revealed one at a time instead of all at once, so the opponent's turn is watchable rather than a single jump-cut (spec/UX: "no animation"). */
export interface AiStep {
  action: Action;
  state: GameState;
  events: GameEvent[];
  botRngs: BotRngs;
}

/** The AI's move on screen, captioned mid-table by `AiReveal`, with the card it put into play shown large when there is one. `seq` tells two reveals of the same move in a row apart. */
interface AiReveal {
  cardId: InstanceId | null;
  label: string;
  /** How many clicks the AI has left, when the move spent one. */
  detail: string | null;
  /** How long the move holds the screen before the AI's next one. */
  holdMs: number;
  seq: number;
}

/** The "Corp's turn" banner as the AI's turn begins. */
interface TurnBanner {
  side: Side;
  holdMs: number;
  seq: number;
}

/** What the AI did over its turn, shown once the turn is over until the human dismisses it or acts. */
export interface TurnRecap {
  side: Side;
  lines: string[];
  more: number;
  seq: number;
}

/** A run-outcome beat waiting its turn on screen. `id` tells two identical beats in a row apart. */
type QueuedRunBeat = RunBeat & { id: number };

export type UiPhase = "home" | "playing" | "gameover";

export interface GameStore {
  phase: UiPhase;
  humanSide: Side;
  difficulty: Difficulty;
  seed: number;
  /** The identities in the current (or last) game — what Rematch and the home screen start from. */
  identities: IdentityChoice;
  gameState: GameState | null;
  log: LogEntry[];
  /** `Date.now()` when the current game started — what `LogEntry.elapsedMs` counts from. */
  gameStartedAt: number;
  selectedCardId: InstanceId | null;
  /** Hand cards picked for the pending prompt (a discard, Carnivore's cost, a choice from HQ), committed together by `commitHandPicks` (read through `handPicks`). */
  pickedHandCards: InstanceId[];
  /** The face-up card under the pointer (or keyboard focus), shown large by `HoverZoom` — Arena-style inspection without clicking. */
  hoveredCardId: InstanceId | null;
  /** Whether `hoveredCardId` came from keyboard focus, so `HoverZoom` shows it without the hover delay. */
  hoverAtOnce: boolean;
  /** The discard pile being looked through in `PileViewer`, if any. */
  openPile: DiscardPile | null;
  /**
   * Whether `GlossaryDrawer` is open, and the entry a tip's "Learn more" opened it at. `opens` counts
   * openings, so one that lands while the drawer is still animating closed moves focus in again.
   */
  glossary: { open: boolean; entryId: GlossaryId | null; opens: number };
  /** Whether `HoverZoom` shows the card key beside a zoomed card: "Show card key" in the ⚙ menu, or K. Remembered in this browser (lib/preferences.ts), and kept across games. */
  showCardKey: boolean;
  /** The card an action button in the open card menu would target (a Trojan's host ice, or the card an install trashes), marked on the table while that button is hovered or focused. */
  targetPreviewId: InstanceId | null;
  /** Whether that action trashes `targetPreviewId`, which marks it as a warning. */
  targetPreviewTrashes: boolean;
  runConfirm: { serverId: ServerId; damage: number; gripSize: number } | null;
  warnedLethalThisGame: boolean;
  botRngs: BotRngs;
  /** The start of the human's latest turn (the start of the game before their first), which Rewind restores. */
  turnStartSnapshot: string | null;
  /** The bots' RNGs at `turnStartSnapshot`, so the AI plays the same way again after a rewind. */
  turnStartBotRngs: BotRngs;
  logLengthAtSnapshot: number;
  /** AI actions still waiting to be revealed on screen; non-empty while the opponent's turn is playing out. */
  pendingAiSteps: AiStep[];
  /** Card instances touched by the most recently revealed step, for a brief highlight — cleared on the next step. */
  highlightedCardIds: InstanceId[];
  /** The AI step on screen, captioned with what it did ("Rez Ice Wall"); the turn controls read the label too. */
  aiReveal: AiReveal | null;
  /** The banner as the AI's turn begins, while it's up. */
  turnBanner: TurnBanner | null;
  /** The recap of the AI's last turn, until dismissed. */
  turnRecap: TurnRecap | null;
  /** Whether the AI's turn is recapped as it ends: "Show turn recap" in the ⚙ menu, or the recap's own "Don't show again". Remembered in this browser (lib/preferences.ts). */
  showTurnRecap: boolean;
  /** How fast the AI's moves play out: set in the ⚙ menu, remembered in this browser (lib/preferences.ts). */
  aiSpeed: AiSpeed;
  /** Which ice's subroutines are currently being revealed one at a time (spec §10.3: "resolution is animated one at a time with a short, skippable delay") — null the rest of the time. */
  resolvingIceId: InstanceId | null;
  /** Subroutine indices (on `resolvingIceId`) still waiting to be shown as resolved. */
  pendingSubroutineReveals: number[];
  /** Subroutine indices already shown as resolved this pass — cleared once the whole reveal finishes. */
  revealedSubroutineIndices: number[];
  /** Run outcomes waiting to be shown by `RunResult`, oldest first; the head is on screen. While any are queued the AI's paced playback waits, so its next move never lands on top of a result the player hasn't seen. */
  runBeats: QueuedRunBeat[];
  /** The score beat whose points have reached their readout (`landScoreBeat`); the readouts leave out the points of any other queued score (`scoresInFlight`). */
  landedScoreBeatId: number | null;

  /** Starts a game. `identities` defaults to the last game's. */
  startGame(humanSide: Side, difficulty: Difficulty, seed: number, identities?: IdentityChoice): void;
  /** Starts the game just played over again: same side, difficulty, seed and identities. */
  rematch(): void;
  /** Picks a saved game (lib/savedGame.ts) back up where it was left, and plays out the AI's reply if it was the AI's move. False, and the save is thrown away, when it can't be read. */
  resumeGame(saved: SavedGame): boolean;
  requestAction(action: Action): void;
  confirmPendingRun(): void;
  cancelPendingRun(): void;
  selectCard(id: InstanceId | null): void;
  toggleHandPick(id: InstanceId): void;
  /** Answers the pending prompt with every picked hand card at once, one engine response each, as a single commit. */
  commitHandPicks(): void;
  /** `atOnce`: skip `HoverZoom`'s hover delay (keyboard focus). */
  setHoveredCard(id: InstanceId | null, atOnce?: boolean): void;
  setOpenPile(pile: DiscardPile | null): void;
  openGlossary(entryId: GlossaryId | null): void;
  closeGlossary(): void;
  toggleCardKey(): void;
  setAiSpeed(speed: AiSpeed): void;
  /** Takes down the recap of the AI's turn, and the highlights on the cards it names. */
  dismissTurnRecap(): void;
  /** Turns the recap on or off from now on; turning it off takes down one that's up. */
  setShowTurnRecap(show: boolean): void;
  setTargetPreview(id: InstanceId | null, trashes?: boolean): void;
  rewindToTurnStart(): void;
  goHome(): void;
  skipAiPlayback(): void;
  /** Resolves the current ice's unbroken subroutines, same as `requestAction({type:"continue-encounter"})`, but reveals them one at a time instead of jumping straight to the fully-resolved state. */
  continueEncounter(): void;
  skipSubroutineReveal(): void;
  /** Takes down the run outcome on screen before its timer does, or the one waiting for the human. */
  advanceRunBeat(): void;
  /** Holds the AI's accessed cards on screen while the pointer is over them, for at most `RUN_BEAT_MAX_HOLD_MS` in all, so a resting pointer can't stall the AI's turn. `id` is the beat's, so a late call for a beat already gone does nothing. */
  pauseRunBeat(id: number): void;
  /** Lets a paused beat carry on with the time it had left. */
  resumeRunBeat(id: number): void;
  /** `ScoreMoment`'s points reach the Agenda tile: the readout counts them from now on. */
  landScoreBeat(id: number): void;
  /** The persistent "End Turn" action: clicks can't be passed (CR §5.6.2b — every click must be spent), so this spends whatever clicks remain on the always-legal click-credit, identical to the player clicking it by hand that many times. The scoring window after the Corp's last click is closed by the engine's `pass` action instead. */
  endTurn(): void;

  humanView(): PlayerView | null;
  legalHumanActions(): Action[];
}

export type SetStore = (partial: Partial<GameStore>) => void;
export type GetStore = () => GameStore;
