import { drawForCorp } from "../actions/draw.js";
import { canScore } from "../actions/rezScore.js";
import type { GameEvent } from "../actions/types.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { CORP_CLICKS_PER_TURN, RUNNER_CLICKS_PER_TURN, maxHandSize } from "../state/player.js";
import type { Prompt } from "../state/prompt.js";
import { runRunPhaseStep, type RunStep } from "./run.js";

/**
 * Clears every card's `flags` at the start of each turn — the only thing
 * `flags` is used for right now is "once per turn" trigger bookkeeping
 * (spec §6.6 / cards/types.ts TriggeredAbility.once), so wiping all of them
 * on both corp-turn-begin and runner-turn-begin is a safe, simple default.
 * Revisit if `flags` grows other, longer-lived uses.
 */
function clearAllCardFlags(state: GameState): GameState {
  const cards = { ...state.cards };
  for (const id of Object.keys(cards) as InstanceId[]) {
    if (Object.keys(cards[id]!.flags).length > 0) cards[id] = { ...cards[id]!, flags: {} };
  }
  return { ...state, cards };
}

/**
 * Named phases, transcribed from CR §11.2 (Corp turn) / §11.3 (Runner turn):
 * corp-turn-begin -> corp-draw -> corp-action -> corp-discard ->
 * runner-turn-begin -> runner-action -> runner-discard -> corp-turn-begin (loop).
 *
 * "-action" phases are the only ones requiring a player decision under
 * normal play; every other phase is deterministic system behavior that
 * `advance()` below runs through automatically. `turnNumber` increments once
 * per player-turn (so Corp's 2nd turn is turnNumber 3, Runner's 2nd is 4).
 */
export type TurnPhase =
  | "corp-turn-begin"
  | "corp-draw"
  | "corp-action"
  | "corp-discard"
  | "runner-turn-begin"
  | "runner-action"
  | "runner-discard"
  | "game-over";

function canScoreAnyAgenda(state: GameState): boolean {
  return Object.values(state.corp.servers).some((server) => server.root.some((cardId) => !canScore(state, cardId)));
}

function runPhaseStep(state: GameState): { state: GameState; events: GameEvent[] } | null {
  switch (state.turn.phase) {
    case "corp-turn-begin": {
      const next: GameState = {
        ...clearAllCardFlags(state),
        corp: { ...state.corp, clicks: CORP_CLICKS_PER_TURN, agendaPointsScoredThisTurn: 0, cannotScoreThisTurn: false },
        // Snapshot BEFORE the Runner's next turn resets it — Public Trail:
        // "play only if the Runner made a successful run during their last
        // turn" needs this to still reflect the turn that just ended.
        runner: { ...state.runner, madeSuccessfulRunLastTurn: state.runner.madeSuccessfulRunThisTurn },
        turn: { ...state.turn, phase: "corp-draw" },
      };
      return { state: next, events: [{ kind: "turn-begins", side: "corp", turnNumber: state.turn.turnNumber }] };
    }
    case "corp-draw": {
      const drawn = drawForCorp(state, 1);
      if (drawn.state.winner !== null) {
        return { state: { ...drawn.state, turn: { ...drawn.state.turn, phase: "game-over" } }, events: drawn.events };
      }
      const next: GameState = { ...drawn.state, turn: { ...drawn.state.turn, phase: "corp-action" } };
      return { state: next, events: drawn.events };
    }
    case "corp-action": {
      // CR §5.6.2: every action is followed by a paid-ability window (a), then
      // another action if the Corp has clicks left (b); with none, the action
      // phase ends (d). The window after the last click waits only while an
      // agenda can be scored, until the Corp passes; scoring Luminal
      // Transubstantiation there gives it clicks to spend again.
      if (state.corp.clicks > 0 || canScoreAnyAgenda(state)) return null;
      const next: GameState = { ...state, turn: { ...state.turn, phase: "corp-discard" } };
      return { state: next, events: [] };
    }
    case "corp-discard": {
      const excess = state.corp.hq.length - maxHandSize(state.corp);
      if (excess <= 0) {
        const next: GameState = { ...state, turn: { ...state.turn, phase: "runner-turn-begin" } };
        return { state: next, events: [{ kind: "corp-discard-ends" }] };
      }
      const prompt: Prompt = {
        player: "corp",
        kind: "discard-to-hand-size",
        options: state.corp.hq,
        min: 1,
        max: excess,
        source: null,
      };
      return { state: { ...state, pendingPrompt: prompt }, events: [{ kind: "discard-required", side: "corp", excess }] };
    }
    case "runner-turn-begin": {
      const next: GameState = {
        ...clearAllCardFlags(state),
        runner: {
          ...state.runner,
          clicks: RUNNER_CLICKS_PER_TURN,
          madeSuccessfulRunThisTurn: false,
          ranServersThisTurn: [],
        },
        turn: { activePlayer: "runner", turnNumber: state.turn.turnNumber + 1, phase: "runner-action" },
      };
      return { state: next, events: [{ kind: "turn-begins", side: "runner", turnNumber: next.turn.turnNumber }] };
    }
    case "runner-action": {
      if (state.runner.clicks > 0) return null;
      const next: GameState = { ...state, turn: { ...state.turn, phase: "runner-discard" } };
      return { state: next, events: [] };
    }
    case "runner-discard": {
      const excess = state.runner.grip.length - maxHandSize(state.runner);
      if (excess <= 0) {
        const next: GameState = {
          ...state,
          turn: { activePlayer: "corp", turnNumber: state.turn.turnNumber + 1, phase: "corp-turn-begin" },
        };
        return { state: next, events: [] };
      }
      const prompt: Prompt = {
        player: "runner",
        kind: "discard-to-hand-size",
        options: state.runner.grip,
        min: 1,
        max: excess,
        source: null,
      };
      return {
        state: { ...state, pendingPrompt: prompt },
        events: [{ kind: "discard-required", side: "runner", excess }],
      };
    }
    case "game-over":
      return null;
  }
}

/**
 * Runs the state forward through deterministic system phases until it
 * reaches a player-actionable phase, a pending prompt or trigger, game over,
 * or a step that produced events. `apply()`'s `finalize` alternates this with
 * `fireTriggers`, so each call corresponds to one meaningful player decision,
 * with every intervening system step captured in `events`.
 *
 * Stopping after every step with events is what keeps trigger timing right:
 * whatever a step caused (a steal, a run ending, a discard phase ending)
 * resolves, prompts included, before the next step can end the action phase
 * or pass the turn (CR §5.4.2 ends the action phase once no clicks are left;
 * nothing the last click caused may still be waiting then). Otherwise the
 * Runner's last-click run would reach the Corp's turn-begin and draw before
 * its steal and run-end triggers resolved. It also means "when your turn
 * begins" triggers resolve before the Corp's mandatory draw.
 *
 * A run (spec §6.4) is its own nested phase machine that can be active
 * during the Runner's action phase — whenever one is, its steps take over
 * instead of the turn's own (a run only ever happens inside
 * `runner-action`, so this is never ambiguous).
 */
export function advance(state: GameState): { state: GameState; events: GameEvent[] } {
  let current = state;
  const events: GameEvent[] = [];
  // Bound the loop defensively — a real game can never cycle through system
  // phases indefinitely without a player action or a prompt intervening.
  for (let i = 0; i < 10_000; i++) {
    if (current.winner !== null || current.pendingPrompt !== null || current.pendingTriggers.length > 0) break;
    const step: RunStep | null = current.run ? runRunPhaseStep(current) : runPhaseStep(current);
    if (step === null) break;
    // Checked after every step, so a winning steal ends the game before the
    // run wraps up and the turn passes to the Corp.
    current = checkWinConditions(step.state);
    events.push(...step.events);
    if (step.events.length > 0) break;
  }
  return { state: current, events };
}

export const AGENDA_POINTS_TO_WIN = 7;

export function checkWinConditions(state: GameState): GameState {
  if (state.winner !== null) return state;
  if (state.corp.agendaPoints >= AGENDA_POINTS_TO_WIN) return { ...state, winner: "corp" };
  if (state.runner.agendaPoints >= AGENDA_POINTS_TO_WIN) return { ...state, winner: "runner" };
  return state;
}

export function isCorpTurn(state: GameState): boolean {
  return state.turn.activePlayer === "corp";
}
