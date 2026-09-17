import { chooseGameAction, type Difficulty } from "@netrunner/ai";
import { getCard, type CardCode } from "@netrunner/data";
import {
  apply,
  decidingSide,
  deserialize,
  getCardScript,
  legalActions,
  newGame,
  serialize,
  seedRng,
  view,
  type Action,
  type ApplyResult,
  type Effect,
  type GameEvent,
  type GameState,
  type InstanceId,
  type PlayerView,
  type ServerId,
  type Side,
} from "@netrunner/engine";
import { create } from "zustand";
import { actionCardId, handPickPrompt, handPicks, toggleHandPick } from "./actionMatch";
import { DEFAULT_IDENTITIES, defaultGameSetup, type IdentityChoice } from "./deck";
import { aiLeadMs, aiStepHoldMs, type AiSpeed } from "./aiPacing";
import { aiPlaybackLabel, describeAction, eventCardIds, turnRecapText } from "./labels";
import type { GlossaryId } from "./glossary";
import type { DiscardPile } from "./piles";
import { loadAiSpeed, loadShowCardKey, loadShowTurnRecap, saveAiSpeed, saveShowCardKey, saveShowTurnRecap } from "./preferences";
import { clearSavedGame, SAVE_VERSION, saveGame, saveGameSetup, type BotRngs, type SavedGame } from "./savedGame";
import {
  holdRunBeatTimer,
  releaseRunBeatTimer,
  runBeatDurationMs,
  runBeatsFromEvents,
  runBeatTimerDueInMs,
  startRunBeatTimer,
  type RunBeat,
  type RunBeatTimer,
} from "./runBeats";
import { cameraStop, GATE_MOVE_MS } from "./runCamera";
import { sceneEntryMs } from "./runZoom";

export interface LogEntry {
  event: GameEvent;
  turnNumber: number;
  side: Side;
  /** Wall-clock milliseconds from the start of the game to when this event was logged. A rewind keeps the entries before it and their times. */
  elapsedMs: number;
}

/** One AI action, already resolved — the action taken, the state right after it, the events it produced, and the bots' RNGs after it. Revealed one at a time instead of all at once, so the opponent's turn is watchable rather than a single jump-cut (spec/UX: "no animation"). */
interface AiStep {
  action: Action;
  state: GameState;
  events: GameEvent[];
  botRngs: BotRngs;
}

/** The AI's move on screen, captioned mid-table by `AiReveal`, with the card it put into play shown large when there is one. `seq` tells two reveals of the same move in a row apart. */
export interface AiReveal {
  cardId: InstanceId | null;
  label: string;
  /** How many clicks the AI has left, when the move spent one. */
  detail: string | null;
  /** How long the move holds the screen before the AI's next one. */
  holdMs: number;
  seq: number;
}

/** The "Corp's turn" banner as the AI's turn begins. */
export interface TurnBanner {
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
export type QueuedRunBeat = RunBeat & { id: number };

export type UiPhase = "home" | "playing" | "gameover";

/**
 * Whether the ⚙ menu offers Rewind: only while a game is being played. Once
 * it's over, Review the table is for looking, and rewinding would take back
 * the result.
 */
export function canRewind(s: { phase: UiPhase; turnStartSnapshot: string | null }): boolean {
  return s.phase === "playing" && s.turnStartSnapshot !== null;
}

interface GameStore {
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
  /** Human-readable description of the most recently revealed AI step (e.g. "Rez Ice Wall") — what the opponent is currently doing, spelled out instead of left to the log. */
  currentStepLabel: string | null;
  /** The AI step on screen. */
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

/** Not store state — a timer doesn't need to trigger a re-render, and there's only ever one store instance. */
let playbackTimerId: ReturnType<typeof setTimeout> | null = null;

/** When the run scene's camera finishes its latest move (`Date.now()` time), so the AI's next step doesn't land while it's still moving. */
let cameraSettlesAt = 0;

/** Notes a camera move from `prev` to `next`: along a run, or into one as the table zooms in and the ice rises (`lib/runZoom.ts`). Closing the scene doesn't hold anything up. */
function noteCameraMove(prev: GameState | null, next: GameState): void {
  const from = prev ? cameraStop(prev) : null;
  const to = cameraStop(next);
  if (to === null || from === to) return;
  const iceCount = next.run ? (next.corp.servers[next.run.attackedServer]?.ice.length ?? 0) : 0;
  cameraSettlesAt = Date.now() + (from === null ? sceneEntryMs(iceCount, GATE_MOVE_MS) : GATE_MOVE_MS);
}

function clearPlaybackTimer(): void {
  if (playbackTimerId !== null) {
    clearTimeout(playbackTimerId);
    playbackTimerId = null;
  }
}

/** Separate from `playbackTimerId`: a run outcome can still be on screen while the human starts a subroutine reveal, which uses that one. */
let runBeatTimeoutId: ReturnType<typeof setTimeout> | null = null;

/** The countdown of the beat on screen, when it has one, and which beat that is. */
let runBeatClock: { id: number; timer: RunBeatTimer } | null = null;

function clearRunBeatTimer(): void {
  if (runBeatTimeoutId !== null) {
    clearTimeout(runBeatTimeoutId);
    runBeatTimeoutId = null;
  }
  runBeatClock = null;
}

/**
 * The engine resolves `continue-encounter` atomically — every unbroken
 * subroutine's effect has already happened by the time `apply()` returns.
 * While a subroutine reveal is pacing, the *true* result sits here (not in
 * `gameState`, so the encounter view stays on the old ice/phase until the
 * reveal finishes) and gets committed once `pendingSubroutineReveals` empties
 * or `skipSubroutineReveal` is called.
 */
let pendingEncounterCommit: { result: ApplyResult; humanSide: Side; difficulty: Difficulty } | null = null;

let aiRevealSeq = 0;

let runBeatSeq = 0;

/** AI actions worth a card reveal — each puts a specific card in front of the player. Installs only reveal when the card lands face up (a Runner install), since a face-down Corp install has nothing to show. A score gets `ScoreMoment` instead. */
const REVEALED_ACTION_TYPES: ReadonlySet<Action["type"]> = new Set(["play", "click-install", "rez", "use-ability"]);

/** How long to wait before revealing the AI's next step: the hold of the step on screen (`lib/aiPacing.ts`), or a lead-in after anything else changed the table. A step right after the run's camera moved waits for the move to finish instead, when that's longer. */
let nextAiWaitMs = 0;

let turnBannerSeq = 0;

let turnRecapSeq = 0;

/** Every event of the AI's turn so far, and its credits as the turn began, for its recap; null outside the AI's turns. */
let aiTurnEvents: GameEvent[] | null = null;
let aiTurnStartCredits = 0;

/**
 * The AI's turn banner, or its recap, held back while a run outcome is on
 * screen, since both would cover it: a run that takes the last click ends the
 * turn along with it. `showNextRunBeat` puts it up once the outcomes are done.
 */
let heldTurnBanner: Side | null = null;
let heldTurnRecap: { recap: Omit<TurnRecap, "seq">; cardIds: InstanceId[] } | null = null;

/** Puts up the recap `trackTurns` held back, if any. */
function showHeldTurnRecap(set: (partial: Partial<GameStore>) => void): void {
  if (heldTurnRecap === null) return;
  set({ turnRecap: { ...heldTurnRecap.recap, seq: ++turnRecapSeq }, highlightedCardIds: heldTurnRecap.cardIds });
  heldTurnRecap = null;
}

/** Clears the turn tracking, and any wait on the run camera, for a game started, resumed or rewound to `state`. `aiTurnUnderway`: the AI's turn is already going, so its recap covers what's left of it. */
function resetTurnTracking(aiTurnUnderway: boolean, state: GameState): void {
  aiTurnEvents = aiTurnUnderway ? [] : null;
  aiTurnStartCredits = state[state.turn.activePlayer].credits;
  heldTurnBanner = null;
  heldTurnRecap = null;
  // A camera move from the table left behind holds nothing up.
  cameraSettlesAt = 0;
}

/**
 * Follows the AI's turns through events as they reach the screen: a turn of
 * the AI's beginning puts up its banner and starts collecting; the human's
 * turn beginning ends the collection in a recap. `after` is the state the
 * events led to. Returns whether a banner went up; a banner or recap that
 * would cover a run outcome still on screen waits for it instead.
 */
function trackTurns(set: (partial: Partial<GameStore>) => void, get: () => GameStore, events: readonly GameEvent[], after: GameState): boolean {
  const { humanSide, aiSpeed } = get();
  const aiSide: Side = humanSide === "corp" ? "runner" : "corp";
  let bannerUp = false;
  for (const event of events) {
    if (event.kind === "turn-begins" && event.side === aiSide) {
      aiTurnEvents = [];
      // Turn-start credits (Smartware Distributor's) come after the event, in a later state; close enough for a recap.
      aiTurnStartCredits = after[aiSide].credits;
      heldTurnRecap = null;
      set({ turnRecap: null });
      if (get().runBeats.length > 0) {
        heldTurnBanner = aiSide;
      } else {
        bannerUp = true;
        set({ turnBanner: { side: aiSide, holdMs: aiLeadMs(true, aiSpeed), seq: ++turnBannerSeq } });
      }
    } else if (event.kind === "turn-begins" && event.side === humanSide && aiTurnEvents !== null) {
      const text = turnRecapText(view(after, humanSide), aiSide, aiTurnEvents, aiTurnStartCredits);
      aiTurnEvents = null;
      if (get().showTurnRecap && after.winner === null && text.lines.length > 0) {
        const recap = { side: aiSide, lines: text.lines, more: text.more };
        if (get().runBeats.length > 0) heldTurnRecap = { recap, cardIds: text.cardIds };
        else set({ turnRecap: { ...recap, seq: ++turnRecapSeq }, highlightedCardIds: text.cardIds });
      }
    } else {
      aiTurnEvents?.push(event);
    }
  }
  return bannerUp;
}

/** The pause after a camera move settles before the AI's next step, so the new gate is seen standing still. */
const CAMERA_SETTLE_PAUSE_MS = 150;

/** Subroutines read faster than a whole opponent action, so pace them a bit tighter than AI_STEP_DELAY_MS. */
const SUBROUTINE_REVEAL_DELAY_MS = 500;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/** Damage one subroutine deals, with the ice's advancement counters where those add to it — the same reading as the AI's `knownLethalDamage`. */
function subroutineDamage(effect: Effect, advancement: number): number {
  if (effect.kind === "netDamage" || effect.kind === "meatDamage") return effect.amount;
  if (effect.kind === "netDamagePerSelfAdvancementCounter") return effect.base + advancement;
  return 0;
}

/**
 * Damage the rezzed ice on `serverId` could deal that none of the Runner's
 * icebreakers can break — ice a breaker of the right type could get through
 * is left out. Read from the Runner's own view: rezzed ice is public.
 */
function unbreakableKnownDamage(state: GameState, serverId: ServerId): number {
  const runnerView = view(state, "runner");
  const server = runnerView.corp.servers[serverId];
  if (!server) return 0;
  const breakerFilters = runnerView.runner.rig.programs.flatMap((id) => {
    const code = runnerView.cards[id]?.code;
    const abilities = code ? (getCardScript(code as CardCode)?.breakAbilities ?? []) : [];
    return abilities.filter((ability) => !ability.selfBreak && !ability.requiresHostedOnCurrentIce).map((ability) => ability.subtypeFilter ?? null);
  });
  let total = 0;
  for (const iceId of server.ice) {
    const card = runnerView.cards[iceId];
    if (!card?.rezzed || !card.code) continue;
    const subtypes = getCard(card.code as CardCode).subtypes;
    if (breakerFilters.some((filter) => filter === null || filter.some((subtype) => subtypes.includes(subtype)))) continue;
    for (const sub of getCardScript(card.code as CardCode)?.subroutines ?? []) total += subroutineDamage(sub.effect, card.counters.advancement);
  }
  return total;
}

/**
 * Computes the AI's turn(s) to completion — i.e. until it's the human's turn
 * to decide, or the game ends — as a sequence of individually-resolved
 * steps rather than one jump to the final state. Every candidate decision
 * here is sub-millisecond in practice (see packages/ai/src/sim.ts
 * benchmarks: 200 games in ~6s), so computing the whole sequence up front
 * never blocks the UI noticeably; only *revealing* the steps is paced (see
 * `schedulePlayback`).
 */
function computeAiSteps(
  state: GameState,
  humanSide: Side,
  difficulty: Difficulty,
  botRngs: BotRngs
): { steps: AiStep[]; botRngs: BotRngs } {
  let current = state;
  let rngs = botRngs;
  const steps: AiStep[] = [];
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
    current = result.state;
    steps.push({ action: choice.action, state: current, events: result.events, botRngs: rngs });
  }
  return { steps, botRngs: rngs };
}

/**
 * Re-pins the rewind snapshot when going from `before` to `after` begins one
 * of the human's turns; otherwise changes nothing. Rewinding to the start of
 * the AI's turn would only let the human watch that turn again, and its
 * playback would have to be restarted. `botRngs` are the bots' RNGs at
 * `after`, and `logLength` is the log's length once `after` is showing.
 */
function turnStartPin(before: GameState, after: GameState, humanSide: Side, botRngs: BotRngs, logLength: number): Partial<GameStore> {
  // The Corp's first turn begins when the last mulligan is answered, with no new turn number.
  const mulligansEnded = before.pendingPrompt?.kind === "mulligan" && after.pendingPrompt?.kind !== "mulligan";
  const turnBegan = after.turn.turnNumber !== before.turn.turnNumber || mulligansEnded;
  if (!turnBegan || after.turn.activePlayer !== humanSide) return {};
  return { turnStartSnapshot: serialize(after), turnStartBotRngs: botRngs, logLengthAtSnapshot: logLength };
}

/**
 * Stamps each event with the turn it happened in and who was acting, starting
 * from the state before the action. A batch that runs past the end of a turn
 * (the last click, End Turn) moves on at its `turn-begins` event, rather than
 * stamping everything with the turn the batch finished in.
 */
function toLogEntries(before: GameState, events: readonly GameEvent[], elapsedMs: number): LogEntry[] {
  let turnNumber = before.turn.turnNumber;
  let side = decidingSide(before);
  return events.map((event) => {
    if (event.kind === "turn-begins") {
      if (typeof event.turnNumber === "number") turnNumber = event.turnNumber;
      if (event.side === "corp" || event.side === "runner") side = event.side;
    }
    return { event, turnNumber, side, elapsedMs };
  });
}

/**
 * What the AI picked when it answered a choice. Resolving the prompt leaves
 * no event naming the option (Wildcat Strike's "of the Corp's choice" just
 * moves credits), so without this the human never learns what was chosen.
 */
function aiChoiceEvent(before: GameState, action: Action): GameEvent | null {
  if (action.type !== "resolve-prompt" || !before.pendingPrompt) return null;
  // The labels as the other side (the human) sees them: a card the AI chose from its own hidden hand stays "a card".
  const prompt = view(before, before.pendingPrompt.player === "corp" ? "runner" : "corp").pendingPrompt!;
  if (!["effect-choice", "effect-choice-subroutine", "choose-card", "choose-card-subroutine"].includes(prompt.kind)) return null;
  // That view names a card from the AI's hidden hand by its place, not its id, so match the option by position.
  const index = (before.pendingPrompt.options as { id: string }[]).findIndex((o) => o.id === action.optionId);
  const option = (prompt.options as { id: string; label: string }[])[index];
  if (!option) return null;
  // The source by its own id, which the log can name once the card is public, rather than by a place in HQ.
  const source = before.pendingPrompt.source;
  return { kind: "chose", side: prompt.player, label: option.label, ...(source ? { cardId: source } : {}) };
}

/** The opponent's-turn readout while the AI has moves queued (`aiPlaybackLabel`): its current move, or, when the result on screen is the human's own run's and waits to be dismissed, that. */
export function aiPlaybackStatus(s: GameStore): string {
  const head = s.runBeats[0];
  return aiPlaybackLabel(s.currentStepLabel, head !== undefined && runBeatDurationMs(head) === null);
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
  currentStepLabel: null,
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
    clearPlaybackTimer();
    clearRunBeatTimer();
    const setup = defaultGameSetup(seed, identities);
    const initial = newGame(setup);
    const botRngs: BotRngs = { corp: seedRng(seed * 2 + 1), runner: seedRng(seed * 2 + 2) };

    set({
      phase: initial.winner !== null ? "gameover" : "playing",
      humanSide,
      difficulty,
      seed,
      identities,
      gameState: initial,
      log: [],
      gameStartedAt: Date.now(),
      selectedCardId: null,
      pickedHandCards: [],
      hoveredCardId: null,
      openPile: null,
      glossary: { open: false, entryId: null, opens: 0 },
      runConfirm: null,
      warnedLethalThisGame: false,
      botRngs,
      turnStartSnapshot: serialize(initial),
      turnStartBotRngs: botRngs,
      logLengthAtSnapshot: 0,
      pendingAiSteps: [],
      highlightedCardIds: [],
      currentStepLabel: null,
      aiReveal: null,
      turnBanner: null,
      turnRecap: null,
      resolvingIceId: null,
      pendingSubroutineReveals: [],
      revealedSubroutineIndices: [],
      runBeats: [],
    });
    pendingEncounterCommit = null;
    resetTurnTracking(false, initial);
    nextAiWaitMs = aiLeadMs(false, get().aiSpeed);
    saveGameSetup({ side: humanSide, difficulty, identities });
    saveProgress(get, botRngs);

    const { steps, botRngs: nextRngs } = computeAiSteps(initial, humanSide, difficulty, botRngs);
    set({ botRngs: nextRngs, pendingAiSteps: steps });
    scheduleNextAiStep(set, get);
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
    clearPlaybackTimer();
    clearRunBeatTimer();
    pendingEncounterCommit = null;
    set({
      phase: restored.winner !== null ? "gameover" : "playing",
      humanSide: saved.humanSide,
      difficulty: saved.difficulty,
      seed: saved.seed,
      identities: saved.identities,
      gameState: restored,
      log: saved.log,
      gameStartedAt: Date.now() - saved.elapsedMs,
      selectedCardId: null,
      pickedHandCards: [],
      hoveredCardId: null,
      openPile: null,
      glossary: { open: false, entryId: null, opens: 0 },
      runConfirm: null,
      warnedLethalThisGame: saved.warnedLethalThisGame,
      botRngs: saved.botRngs,
      turnStartSnapshot: saved.turnStartSnapshot,
      turnStartBotRngs: saved.turnStartBotRngs,
      logLengthAtSnapshot: saved.logLengthAtSnapshot,
      pendingAiSteps: [],
      highlightedCardIds: [],
      currentStepLabel: null,
      aiReveal: null,
      turnBanner: null,
      turnRecap: null,
      resolvingIceId: null,
      pendingSubroutineReveals: [],
      revealedSubroutineIndices: [],
      runBeats: [],
    });
    resetTurnTracking(restored.turn.activePlayer !== saved.humanSide, restored);
    nextAiWaitMs = aiLeadMs(false, get().aiSpeed);
    const { steps, botRngs } = computeAiSteps(restored, saved.humanSide, saved.difficulty, saved.botRngs);
    set({ botRngs, pendingAiSteps: steps });
    scheduleNextAiStep(set, get);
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
      const damage = unbreakableKnownDamage(gameState, action.serverId);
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
      heldTurnRecap = null;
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
    clearPlaybackTimer();
    clearRunBeatTimer();
    pendingEncounterCommit = null;
    const { turnStartSnapshot, turnStartBotRngs, logLengthAtSnapshot, log, humanSide, difficulty } = get();
    if (!turnStartSnapshot) return;
    const restored = deserialize(turnStartSnapshot);
    set({
      gameState: restored,
      log: log.slice(0, logLengthAtSnapshot),
      selectedCardId: null,
      pickedHandCards: [],
      hoveredCardId: null,
      runConfirm: null,
      phase: restored.winner !== null ? "gameover" : "playing",
      pendingAiSteps: [],
      highlightedCardIds: [],
      currentStepLabel: null,
      aiReveal: null,
      turnBanner: null,
      turnRecap: null,
      resolvingIceId: null,
      pendingSubroutineReveals: [],
      revealedSubroutineIndices: [],
      runBeats: [],
    });
    resetTurnTracking(restored.turn.activePlayer !== humanSide, restored);
    nextAiWaitMs = aiLeadMs(false, get().aiSpeed);
    saveProgress(get, turnStartBotRngs);
    // Before the human's first turn the snapshot is the start of the game,
    // which the AI may be the one to play from.
    const { steps, botRngs } = computeAiSteps(restored, humanSide, difficulty, turnStartBotRngs);
    set({ botRngs, pendingAiSteps: steps });
    scheduleNextAiStep(set, get);
  },

  goHome() {
    clearPlaybackTimer();
    clearRunBeatTimer();
    pendingEncounterCommit = null;
    aiTurnEvents = null;
    heldTurnBanner = null;
    heldTurnRecap = null;
    cameraSettlesAt = 0;
    clearSavedGame();
    set({
      phase: "home",
      gameState: null,
      openPile: null,
      glossary: { open: false, entryId: null, opens: 0 },
      log: [],
      selectedCardId: null,
      pickedHandCards: [],
      hoveredCardId: null,
      runConfirm: null,
      pendingAiSteps: [],
      highlightedCardIds: [],
      currentStepLabel: null,
      aiReveal: null,
      turnBanner: null,
      turnRecap: null,
      resolvingIceId: null,
      pendingSubroutineReveals: [],
      revealedSubroutineIndices: [],
      runBeats: [],
    });
  },

  /** Jump straight to the end of the opponent's turn instead of watching it play out — the board is already correct move-by-move, this just skips the pacing. Skips the run outcomes those steps queue up too. */
  skipAiPlayback() {
    clearPlaybackTimer();
    const { pendingAiSteps } = get();
    for (const step of pendingAiSteps) {
      revealAiStep(set, get, step);
    }
    clearRunBeatTimer();
    heldTurnBanner = null;
    set({ pendingAiSteps: [], currentStepLabel: null, aiReveal: null, turnBanner: null, runBeats: [] });
    // Skipped past the run outcomes a recap was waiting on.
    showHeldTurnRecap(set);
  },

  continueEncounter() {
    const { gameState, humanSide, difficulty } = get();
    if (!gameState) return;
    const iceId = currentIceId(gameState);
    const result = apply(gameState, { type: "continue-encounter" });
    if (result.error) return; // legalActions is authoritative; the UI should never have offered this

    const subEvents = result.events.filter(
      (e): e is GameEvent & { index: number } => e.kind === "subroutine-resolved" && typeof e.index === "number"
    );

    if (iceId === null || subEvents.length === 0 || prefersReducedMotion()) {
      commitHumanResult(set, get, result, { type: "continue-encounter" }, humanSide, difficulty);
      return;
    }

    clearPlaybackTimer();
    pendingEncounterCommit = { result, humanSide, difficulty };
    set({ resolvingIceId: iceId, pendingSubroutineReveals: subEvents.map((e) => e.index), revealedSubroutineIndices: [] });
    scheduleNextSubroutineReveal(set, get);
  },

  /** Jump straight past the reveal to the fully-resolved state — same relationship to `continueEncounter` as `skipAiPlayback` has to the AI's turn. */
  skipSubroutineReveal() {
    clearPlaybackTimer();
    const commit = pendingEncounterCommit;
    pendingEncounterCommit = null;
    set({ resolvingIceId: null, pendingSubroutineReveals: [], revealedSubroutineIndices: [] });
    if (commit) commitHumanResult(set, get, commit.result, { type: "continue-encounter" }, commit.humanSide, commit.difficulty);
  },

  advanceRunBeat() {
    showNextRunBeat(set, get);
  },

  pauseRunBeat(id) {
    const head = get().runBeats[0];
    // Result banners keep their pace, and the human's own accesses have no timer to pause.
    if (head?.id !== id || head.kind !== "access" || runBeatClock?.id !== id) return;
    const held = holdRunBeatTimer(runBeatClock.timer, Date.now());
    if (held !== runBeatClock.timer) setRunBeatClock(set, get, id, held);
  },

  resumeRunBeat(id) {
    if (runBeatClock?.id !== id) return;
    const released = releaseRunBeatTimer(runBeatClock.timer, Date.now());
    if (released !== runBeatClock.timer) setRunBeatClock(set, get, id, released);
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

/**
 * Saves the game on screen, whose bots' RNGs are `botRngs`, so a reload can
 * resume it (lib/savedGame.ts); a finished game has nothing to resume. Called
 * before the AI's reply is computed, so the save never holds moves the human
 * hasn't seen.
 */
function saveProgress(get: () => GameStore, botRngs: BotRngs): void {
  const s = get();
  if (!s.gameState || s.gameState.winner !== null) {
    clearSavedGame();
    return;
  }
  saveGame({
    version: SAVE_VERSION,
    humanSide: s.humanSide,
    difficulty: s.difficulty,
    seed: s.seed,
    identities: s.identities,
    turnNumber: s.gameState.turn.turnNumber,
    state: serialize(s.gameState),
    botRngs,
    log: s.log,
    elapsedMs: Date.now() - s.gameStartedAt,
    warnedLethalThisGame: s.warnedLethalThisGame,
    turnStartSnapshot: s.turnStartSnapshot,
    turnStartBotRngs: s.turnStartBotRngs,
    logLengthAtSnapshot: s.logLengthAtSnapshot,
  });
}

/** Applies one already-computed AI step to visible state — advances gameState/log/phase and (re)pins turnStartSnapshot when the step begins one of the human's turns. Also sets `currentStepLabel` to a human-readable description of the action itself (reusing the same `describeAction` used for the human's own action buttons), so the opponent's turn reads as "Rez Ice Wall", "Install Cleaver", etc. instead of only showing up in the log afterward, and `aiReveal`, which captions the move mid-table with the clicks the AI has left and, when the step put a visible card into play, shows that card large. The step's hold (`lib/aiPacing.ts`) becomes the wait before the next one. A step that begins or ends the AI's turn puts up its banner or recap (`trackTurns`). A step that accesses cards or ends a run queues its outcome for `RunResult`. An answered choice is logged as its own entry, so History says what the AI picked. */
function revealAiStep(set: (partial: Partial<GameStore>) => void, get: () => GameStore, step: AiStep): void {
  const { gameState: prev, log, gameStartedAt, humanSide, aiSpeed } = get();
  const choice = prev ? aiChoiceEvent(prev, step.action) : null;
  const elapsedMs = Date.now() - gameStartedAt;
  const newLog = [
    ...log,
    ...(prev && choice ? toLogEntries(prev, [choice], elapsedMs) : []),
    ...toLogEntries(prev ?? step.state, step.events, elapsedMs),
  ];
  const humanView = view(step.state, humanSide);
  noteCameraMove(prev, step.state);
  // An answered prompt's option labels are gone afterward, so name the choice from the view before it.
  const label = describeAction(step.action.type === "resolve-prompt" && prev ? view(prev, humanSide) : humanView, step.action);
  const cardId = REVEALED_ACTION_TYPES.has(step.action.type) ? actionCardId(step.action) : null;
  const revealed = cardId !== null && humanView.cards[cardId]?.code != null;
  let holdMs = aiStepHoldMs(step.action, { revealed, inRun: prev?.run != null || step.state.run !== null }, aiSpeed);
  set({
    gameState: step.state,
    log: newLog,
    phase: step.state.winner !== null ? "gameover" : "playing",
    ...(prev ? turnStartPin(prev, step.state, humanSide, step.botRngs, newLog.length) : {}),
    highlightedCardIds: step.events.flatMap(eventCardIds),
    currentStepLabel: label,
    aiReveal: { cardId: revealed ? cardId : null, label, detail: prev ? clicksLeftDetail(prev, step.state) : null, holdMs, seq: ++aiRevealSeq },
  });
  // Outcomes first, so a turn banner these events put up waits for them.
  enqueueRunBeats(
    set,
    get,
    runBeatsFromEvents({
      events: step.events,
      action: step.action,
      viewAfter: humanView,
      humanSide,
      attackedServer: prev?.run?.attackedServer ?? step.state.run?.attackedServer ?? null,
      promptSource: step.state.pendingPrompt?.source ?? null,
    })
  );
  if (trackTurns(set, get, step.events, step.state)) holdMs = Math.max(holdMs, aiLeadMs(true, aiSpeed));
  nextAiWaitMs = holdMs;
  if (step.state.winner !== null) clearSavedGame();
}

/** Reveals `pendingAiSteps` one at a time, each after `nextAiWaitMs`, so the opponent's turn is watchable instead of a single jump-cut. Waits while a run outcome is on screen; `showNextRunBeat` picks it back up. */
function scheduleNextAiStep(set: (partial: Partial<GameStore>) => void, get: () => GameStore): void {
  clearPlaybackTimer();
  if (get().runBeats.length > 0) return;
  const [next, ...rest] = get().pendingAiSteps;
  if (!next) return;

  const reveal = () => {
    revealAiStep(set, get, next);
    set({ pendingAiSteps: rest });
    scheduleNextAiStep(set, get);
  };

  // Kept under prefers-reduced-motion: `AiReveal` and the rest drop their motion, but a move needs time on screen to be seen at all.
  const untilCameraSettles = cameraSettlesAt + CAMERA_SETTLE_PAUSE_MS - Date.now();
  playbackTimerId = setTimeout(reveal, Math.max(nextAiWaitMs, untilCameraSettles));
}

/** "2 clicks left" when the AI's move from `before` to `after` spent a click of its turn; "last click" when it spent the last, whether or not that ended the turn. */
function clicksLeftDetail(before: GameState, after: GameState): string | null {
  const side = before.turn.activePlayer;
  if (decidingSide(before) !== side || before[side].clicks === 0) return null;
  const left = after.turn.activePlayer === side ? after[side].clicks : 0;
  if (left >= before[side].clicks) return null;
  return left === 0 ? "last click" : `${left} click${left === 1 ? "" : "s"} left`;
}

/** The ice instance currently being approached/encountered, read directly off a `GameState` (not a redacted `PlayerView` — the caller already has the true state at hand). Mirrors `EncounterView`'s identical helper over a `PlayerView`. */
function currentIceId(state: GameState): InstanceId | null {
  const run = state.run;
  if (!run || run.approachIndex < 0) return null;
  const server = state.corp.servers[run.attackedServer];
  return server?.ice[run.approachIndex] ?? null;
}

/**
 * Commits an already-computed `ApplyResult` of the human's own action to
 * visible state, then kicks off the AI's reply. Shared by `applyHumanAction`
 * (commits immediately) and `continueEncounter`/`skipSubroutineReveal`
 * (commit only once the subroutine-reveal pacing finishes or is skipped) —
 * both cases end the same way: the human's own action is visible instantly,
 * and only the opponent's subsequent reply is paced. `action` is what
 * produced `result`, which the run outcome needs to tell a jack-out apart.
 */
function commitHumanResult(
  set: (partial: Partial<GameStore>) => void,
  get: () => GameStore,
  result: ApplyResult,
  action: Action,
  humanSide: Side,
  difficulty: Difficulty
): void {
  const { gameState, log, gameStartedAt, botRngs } = get();
  if (!gameState) return;

  // Defensive: whatever this commits supersedes any subroutine reveal still
  // in flight (there shouldn't be one live at the same time as a second
  // human action, but if one ever slips through, self-heal rather than
  // leaving `resolvingIceId` stuck with no timer left to clear it).
  clearPlaybackTimer();
  pendingEncounterCommit = null;
  // Acting moves on from a recap, including one still waiting to go up.
  heldTurnRecap = null;
  const newLog = [...log, ...toLogEntries(gameState, result.events, Date.now() - gameStartedAt)];
  noteCameraMove(gameState, result.state);
  set({
    gameState: result.state,
    log: newLog,
    resolvingIceId: null,
    pendingSubroutineReveals: [],
    revealedSubroutineIndices: [],
    selectedCardId: null,
      pickedHandCards: [],
    // The hovered card may just have left its zone (installed from the
    // hand, say), in which case its mouseleave never fires.
    hoveredCardId: null,
    highlightedCardIds: [],
    currentStepLabel: null,
    aiReveal: null,
    turnBanner: null,
    turnRecap: null,
    phase: result.state.winner !== null ? "gameover" : "playing",
    ...turnStartPin(gameState, result.state, humanSide, botRngs, newLog.length),
  });
  saveProgress(get, botRngs);
  // Acting moves on from the human's own accessed cards, which otherwise wait for them.
  const waiting = get().runBeats[0];
  if (waiting && runBeatDurationMs(waiting) === null) showNextRunBeat(set, get);
  // Outcomes first, so a turn banner these events put up (a jack-out with the last click) waits for them.
  enqueueRunBeats(
    set,
    get,
    runBeatsFromEvents({
      events: result.events,
      action,
      viewAfter: view(result.state, humanSide),
      humanSide,
      attackedServer: gameState.run?.attackedServer ?? result.state.run?.attackedServer ?? null,
      promptSource: result.state.pendingPrompt?.source ?? null,
    })
  );
  nextAiWaitMs = aiLeadMs(trackTurns(set, get, result.events, result.state), get().aiSpeed);

  const { steps, botRngs: nextRngs } = computeAiSteps(result.state, humanSide, difficulty, botRngs);
  set({ botRngs: nextRngs, pendingAiSteps: steps });
  scheduleNextAiStep(set, get);
}

function applyHumanAction(
  set: (partial: Partial<GameStore>) => void,
  get: () => GameStore,
  action: Action,
  humanSide: Side,
  difficulty: Difficulty
): void {
  const { gameState } = get();
  if (!gameState) return;
  let result = apply(gameState, action);
  if (result.error) return; // legalActions is authoritative; the UI should never have offered this
  if (startsIcelessRun(gameState, result.state, humanSide)) {
    const onward = apply(result.state, { type: "continue-movement" });
    if (!onward.error) result = { state: onward.state, events: [...result.events, ...onward.events] };
  }
  commitHumanResult(set, get, result, action, humanSide, difficulty);
}

/**
 * Whether the human just started a run on a server with no ice. Its first
 * stop is Movement, whose only choice is jacking out before the server, so
 * the human's run goes straight on to approach it. The engine and the bots
 * still stop there.
 */
export function startsIcelessRun(before: GameState, after: GameState, humanSide: Side): boolean {
  const run = after.run;
  return (
    humanSide === "runner" &&
    before.run === null &&
    run !== null &&
    run.phase === "movement" &&
    after.corp.servers[run.attackedServer]?.ice.length === 0 &&
    after.pendingPrompt === null &&
    decidingSide(after) === "runner"
  );
}

/** Reveals `pendingSubroutineReveals` one at a time, paced by SUBROUTINE_REVEAL_DELAY_MS, committing the already-fully-resolved `pendingEncounterCommit` once the queue empties. Mirrors `scheduleNextAiStep`. */
function scheduleNextSubroutineReveal(set: (partial: Partial<GameStore>) => void, get: () => GameStore): void {
  clearPlaybackTimer();
  const [next, ...rest] = get().pendingSubroutineReveals;
  if (next === undefined) {
    const commit = pendingEncounterCommit;
    pendingEncounterCommit = null;
    set({ resolvingIceId: null, pendingSubroutineReveals: [], revealedSubroutineIndices: [] });
    if (commit) commitHumanResult(set, get, commit.result, { type: "continue-encounter" }, commit.humanSide, commit.difficulty);
    return;
  }

  const reveal = () => {
    set({ pendingSubroutineReveals: rest, revealedSubroutineIndices: [...get().revealedSubroutineIndices, next] });
    scheduleNextSubroutineReveal(set, get);
  };

  if (prefersReducedMotion()) {
    reveal();
  } else {
    playbackTimerId = setTimeout(reveal, SUBROUTINE_REVEAL_DELAY_MS);
  }
}

/** Queues run outcomes for `RunResult`, starting the display timer if nothing was already showing. */
function enqueueRunBeats(set: (partial: Partial<GameStore>) => void, get: () => GameStore, beats: RunBeat[]): void {
  if (beats.length === 0) return;
  const queued = get().runBeats;
  set({ runBeats: [...queued, ...beats.map((beat) => ({ ...beat, id: ++runBeatSeq }))] });
  if (queued.length === 0) scheduleRunBeatAdvance(set, get);
}

/** Not skipped under prefers-reduced-motion, unlike the other pacing here: `RunResult` and `ScoreMoment` drop the motion, but the outcome is information the player needs time to read. A beat with no duration (the human's own accesses) gets no timer and waits to be dismissed. */
function scheduleRunBeatAdvance(set: (partial: Partial<GameStore>) => void, get: () => GameStore): void {
  clearRunBeatTimer();
  const head = get().runBeats[0];
  const duration = head ? runBeatDurationMs(head) : null;
  if (head && duration !== null) setRunBeatClock(set, get, head.id, startRunBeatTimer(duration, Date.now()));
}

/** Sets the beat's countdown and the one timeout that acts on it: the beat ending if it's running, or its hold running out if a hover stopped it. */
function setRunBeatClock(set: (partial: Partial<GameStore>) => void, get: () => GameStore, id: number, timer: RunBeatTimer): void {
  if (runBeatTimeoutId !== null) clearTimeout(runBeatTimeoutId);
  runBeatClock = { id, timer };
  runBeatTimeoutId = setTimeout(() => {
    runBeatTimeoutId = null;
    if (timer.state === "running") showNextRunBeat(set, get);
    else setRunBeatClock(set, get, id, releaseRunBeatTimer(timer, Date.now()));
  }, runBeatTimerDueInMs(timer, Date.now()));
}

/** Takes down the outcome on screen and shows the next one, or, with none left, puts up a held turn banner or recap and lets the AI's paused playback carry on. */
function showNextRunBeat(set: (partial: Partial<GameStore>) => void, get: () => GameStore): void {
  const { runBeats, pendingAiSteps } = get();
  if (runBeats.length === 0) return;
  clearRunBeatTimer();
  const rest = runBeats.slice(1);
  set({ runBeats: rest });
  if (rest.length > 0) {
    scheduleRunBeatAdvance(set, get);
    return;
  }
  // The outcome already had its time on screen; the banner hasn't.
  nextAiWaitMs = aiLeadMs(heldTurnBanner !== null, get().aiSpeed);
  if (heldTurnBanner !== null) {
    set({ turnBanner: { side: heldTurnBanner, holdMs: nextAiWaitMs, seq: ++turnBannerSeq } });
    heldTurnBanner = null;
  }
  showHeldTurnRecap(set);
  // Only when the AI actually has steps waiting: scheduling clears the shared
  // playback timer, which could be pacing the human's own subroutine reveal.
  if (pendingAiSteps.length > 0) scheduleNextAiStep(set, get);
}
