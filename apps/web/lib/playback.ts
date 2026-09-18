import type { Difficulty } from "@netrunner/ai";
import { apply, serialize, view, type Action, type ApplyResult, type GameEvent, type GameState, type InstanceId, type Side } from "@netrunner/engine";
import { actionCardId } from "./actionMatch";
import { aiLeadMs, aiStepHoldMs } from "./aiPacing";
import { aiChoiceEvent, clicksLeftDetail, computeAiSteps, startsIcelessRun, toLogEntries, turnStartPin } from "./aiSteps";
import { eventCardIds, turnRecapText } from "./eventText";
import { describeAction } from "./labels";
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
import { clearSavedGame, SAVE_VERSION, saveGame, type BotRngs } from "./savedGame";
import type { AiStep, GameStore, GetStore, SetStore, TurnRecap } from "./storeTypes";

/**
 * What reaches the screen, and when. The engine resolves every action at
 * once; this paces the result: the AI's moves one at a time (`revealAiStep`),
 * a run's subroutines one at a time, run outcomes and scores (`runBeats`),
 * the AI's turn banner and recap, and waits for the run camera. The timers and
 * counters it keeps aren't store state — they don't need to re-render
 * anything — so they live in this module, and the store's actions go through
 * the functions below to touch them.
 */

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
function showHeldTurnRecap(set: SetStore): void {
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
function trackTurns(set: SetStore, get: GetStore, events: readonly GameEvent[], after: GameState): boolean {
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

/**
 * Saves the game on screen, whose bots' RNGs are `botRngs`, so a reload can
 * resume it (lib/savedGame.ts); a finished game has nothing to resume. Called
 * before the AI's reply is computed, so the save never holds moves the human
 * hasn't seen.
 */
export function saveProgress(get: GetStore, botRngs: BotRngs): void {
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

/** Applies one already-computed AI step to visible state — advances gameState/log/phase and (re)pins turnStartSnapshot when the step begins one of the human's turns. Also sets `aiReveal`, whose label describes the action itself (the same `describeAction` the human's own buttons use), so the opponent's turn reads as "Rez Ice Wall", "Install Cleaver", etc. instead of only showing up in the log afterward; it captions the move mid-table with the clicks the AI has left and, when the step put a visible card into play, shows that card large. The step's hold (`lib/aiPacing.ts`) becomes the wait before the next one. A step that begins or ends the AI's turn puts up its banner or recap (`trackTurns`). A step that accesses cards or ends a run queues its outcome for `RunResult`. An answered choice is logged as its own entry, so History says what the AI picked. */
function revealAiStep(set: SetStore, get: GetStore, step: AiStep): void {
  const { gameState: prev, log, gameStartedAt, humanSide, aiSpeed } = get();
  const choice = prev ? aiChoiceEvent(prev, step.action) : null;
  const elapsedMs = Date.now() - gameStartedAt;
  const newLog = [...log, ...(prev && choice ? toLogEntries(prev, [choice], elapsedMs) : []), ...toLogEntries(prev ?? step.state, step.events, elapsedMs)];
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
function scheduleNextAiStep(set: SetStore, get: GetStore): void {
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

/**
 * Commits an already-computed `ApplyResult` of the human's own action to
 * visible state, then kicks off the AI's reply. Shared by `applyHumanAction`
 * (commits immediately) and `continueEncounter`/`skipSubroutineReveal`
 * (commit only once the subroutine-reveal pacing finishes or is skipped) —
 * both cases end the same way: the human's own action is visible instantly,
 * and only the opponent's subsequent reply is paced. `action` is what
 * produced `result`, which the run outcome needs to tell a jack-out apart.
 */
export function commitHumanResult(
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

export function applyHumanAction(set: SetStore, get: GetStore, action: Action, humanSide: Side, difficulty: Difficulty): void {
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

/** Reveals `pendingSubroutineReveals` one at a time, paced by SUBROUTINE_REVEAL_DELAY_MS, committing the already-fully-resolved `pendingEncounterCommit` once the queue empties. Mirrors `scheduleNextAiStep`. */
function scheduleNextSubroutineReveal(set: SetStore, get: GetStore): void {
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
function enqueueRunBeats(set: SetStore, get: GetStore, beats: RunBeat[]): void {
  if (beats.length === 0) return;
  const queued = get().runBeats;
  set({ runBeats: [...queued, ...beats.map((beat) => ({ ...beat, id: ++runBeatSeq }))] });
  if (queued.length === 0) scheduleRunBeatAdvance(set, get);
}

/** Not skipped under prefers-reduced-motion, unlike the other pacing here: `RunResult` and `ScoreMoment` drop the motion, but the outcome is information the player needs time to read. A beat with no duration (the human's own accesses) gets no timer and waits to be dismissed. */
function scheduleRunBeatAdvance(set: SetStore, get: GetStore): void {
  clearRunBeatTimer();
  const head = get().runBeats[0];
  const duration = head ? runBeatDurationMs(head) : null;
  if (head && duration !== null) setRunBeatClock(set, get, head.id, startRunBeatTimer(duration, Date.now()));
}

/** Sets the beat's countdown and the one timeout that acts on it: the beat ending if it's running, or its hold running out if a hover stopped it. */
function setRunBeatClock(set: SetStore, get: GetStore, id: number, timer: RunBeatTimer): void {
  if (runBeatTimeoutId !== null) clearTimeout(runBeatTimeoutId);
  runBeatClock = { id, timer };
  runBeatTimeoutId = setTimeout(
    () => {
      runBeatTimeoutId = null;
      if (timer.state === "running") showNextRunBeat(set, get);
      else setRunBeatClock(set, get, id, releaseRunBeatTimer(timer, Date.now()));
    },
    runBeatTimerDueInMs(timer, Date.now())
  );
}

/** Takes down the outcome on screen and shows the next one, or, with none left, puts up a held turn banner or recap and lets the AI's paused playback carry on. */
export function showNextRunBeat(set: SetStore, get: GetStore): void {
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

/** Stops everything paced and forgets what was waiting, for a game started, resumed or rewound to `state`. `aiTurnUnderway`: the AI's turn is already going, so its recap covers what's left of it. */
export function resetPlayback(state: GameState, aiTurnUnderway: boolean, aiSpeed: GameStore["aiSpeed"]): void {
  clearPlaybackTimer();
  clearRunBeatTimer();
  pendingEncounterCommit = null;
  resetTurnTracking(aiTurnUnderway, state);
  nextAiWaitMs = aiLeadMs(false, aiSpeed);
}

/** Stops everything paced, for leaving the game. */
export function stopPlayback(): void {
  clearPlaybackTimer();
  clearRunBeatTimer();
  pendingEncounterCommit = null;
  aiTurnEvents = null;
  heldTurnBanner = null;
  heldTurnRecap = null;
  cameraSettlesAt = 0;
}

/** Computes the AI's moves from `state` on, until the human's next decision, and starts showing them. */
export function startAiReply(set: SetStore, get: GetStore, state: GameState, botRngs: BotRngs): void {
  const { humanSide, difficulty } = get();
  const { steps, botRngs: nextRngs } = computeAiSteps(state, humanSide, difficulty, botRngs);
  set({ botRngs: nextRngs, pendingAiSteps: steps });
  scheduleNextAiStep(set, get);
}

/** Jumps to the end of the AI's queued moves, and past the run outcomes they queue. */
export function skipAiPlayback(set: SetStore, get: GetStore): void {
  clearPlaybackTimer();
  for (const step of get().pendingAiSteps) revealAiStep(set, get, step);
  clearRunBeatTimer();
  heldTurnBanner = null;
  set({ pendingAiSteps: [], aiReveal: null, turnBanner: null, runBeats: [] });
  // Skipped past the run outcomes a recap was waiting on.
  showHeldTurnRecap(set);
}

/** Paces the subroutines `result` resolved, one at a time, before committing it; with nothing to pace, commits at once. */
export function startSubroutineReveal(set: SetStore, get: GetStore, iceId: InstanceId | null, result: ApplyResult): void {
  const { humanSide, difficulty } = get();
  const subEvents = result.events.filter((e): e is Extract<GameEvent, { kind: "subroutine-resolved" }> => e.kind === "subroutine-resolved");
  if (iceId === null || subEvents.length === 0 || prefersReducedMotion()) {
    commitHumanResult(set, get, result, { type: "continue-encounter" }, humanSide, difficulty);
    return;
  }
  clearPlaybackTimer();
  pendingEncounterCommit = { result, humanSide, difficulty };
  set({ resolvingIceId: iceId, pendingSubroutineReveals: subEvents.map((e) => e.index), revealedSubroutineIndices: [] });
  scheduleNextSubroutineReveal(set, get);
}

/** Jumps past a subroutine reveal to the resolved encounter. */
export function skipSubroutineReveal(set: SetStore, get: GetStore): void {
  clearPlaybackTimer();
  const commit = pendingEncounterCommit;
  pendingEncounterCommit = null;
  set({ resolvingIceId: null, pendingSubroutineReveals: [], revealedSubroutineIndices: [] });
  if (commit) commitHumanResult(set, get, commit.result, { type: "continue-encounter" }, commit.humanSide, commit.difficulty);
}

/** Holds the AI's accessed cards on screen while hovered (`GameStore.pauseRunBeat`). */
export function pauseRunBeat(set: SetStore, get: GetStore, id: number): void {
  const head = get().runBeats[0];
  // Result banners keep their pace, and the human's own accesses have no timer to pause.
  if (head?.id !== id || head.kind !== "access" || runBeatClock?.id !== id) return;
  const held = holdRunBeatTimer(runBeatClock.timer, Date.now());
  if (held !== runBeatClock.timer) setRunBeatClock(set, get, id, held);
}

/** Lets a paused beat carry on with the time it had left. */
export function resumeRunBeat(set: SetStore, get: GetStore, id: number): void {
  if (runBeatClock?.id !== id) return;
  const released = releaseRunBeatTimer(runBeatClock.timer, Date.now());
  if (released !== runBeatClock.timer) setRunBeatClock(set, get, id, released);
}

/** Forgets a turn recap still waiting behind a run outcome. */
export function dropHeldTurnRecap(): void {
  heldTurnRecap = null;
}
