import type { GameEvent, RuleViolation } from "../actions/types.js";
import type { ZoneRef } from "../state/card.js";
import type { GameState } from "../state/game.js";
import { STARTING_HAND_SIZE } from "../state/player.js";
import type { Prompt } from "../state/prompt.js";
import type { Side } from "../state/side.js";
import { shuffle } from "../util/rng.js";

/** The two answers to a "mulligan" prompt. */
export const KEEP_HAND = "keep";
export const TAKE_MULLIGAN = "mulligan";

/** CR §1.6.6: once starting hands are drawn, the Corp may take a mulligan, then the Runner may. */
export function mulliganPrompt(player: Side): Prompt {
  return { player, kind: "mulligan", options: [KEEP_HAND, TAKE_MULLIGAN], min: 1, max: 1, source: null };
}

/**
 * CR §1.6.6: shuffles `side`'s starting hand back into their deck and draws a
 * new starting hand. Uses the game's own RNG, so the same seed and the same
 * choices deal the same hands.
 */
export function takeMulligan(state: GameState, side: Side): GameState {
  const corp = side === "corp";
  const handZone: ZoneRef = corp ? { kind: "hq" } : { kind: "grip" };
  const deckZone: ZoneRef = corp ? { kind: "rd" } : { kind: "stack" };
  const shuffled = shuffle(corp ? [...state.corp.hq, ...state.corp.rd] : [...state.runner.grip, ...state.runner.stack], state.rng);
  const hand = shuffled.result.slice(0, STARTING_HAND_SIZE);
  const deck = shuffled.result.slice(STARTING_HAND_SIZE);
  const cards = { ...state.cards };
  for (const id of hand) cards[id] = { ...cards[id]!, zone: handZone };
  for (const id of deck) cards[id] = { ...cards[id]!, zone: deckZone };
  return {
    ...state,
    rng: shuffled.state,
    cards,
    corp: corp ? { ...state.corp, hq: hand, rd: deck } : state.corp,
    runner: corp ? state.runner : { ...state.runner, grip: hand, stack: deck },
  };
}

/**
 * Answers the pending mulligan prompt. The Corp's answer asks the Runner
 * next; once the Runner has answered no prompt is left, so `advance()` goes
 * on into the Corp's first turn (CR §1.6.7), draw included.
 */
export function resolveMulligan(state: GameState, optionId: string | null): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const prompt = state.pendingPrompt;
  if (prompt?.kind !== "mulligan") return { state, events: [], error: { message: "No mulligan prompt" } };
  if (optionId !== KEEP_HAND && optionId !== TAKE_MULLIGAN) {
    return { state, events: [], error: { message: "Must keep the hand or take a mulligan" } };
  }
  const side = prompt.player;
  const decided = optionId === TAKE_MULLIGAN ? takeMulligan(state, side) : state;
  return {
    state: { ...decided, pendingPrompt: side === "corp" ? mulliganPrompt("runner") : null },
    events: [{ kind: optionId === TAKE_MULLIGAN ? "mulligan-taken" : "hand-kept", side }],
  };
}
