import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { moveCard } from "../state/zones.js";
import { resolveAccessTrashDecision } from "../phases/breach.js";
import type { GameEvent, RuleViolation } from "./types.js";

/**
 * Resolves the pending prompt. Two kinds exist:
 * - "discard-to-hand-size" (CR §5.5.4c) — one card discarded per response;
 *   the phase machine (`advance`) re-issues the prompt if more discards are
 *   still needed, since hand size vs. max hand size is recomputed each time
 *   rather than tracked as a counter.
 * - "access-trash-decision" (CR §7.2.2, M4) — pay-to-trash during a breach.
 */
export function applyResolvePrompt(
  state: GameState,
  optionId: string | null
): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const prompt = state.pendingPrompt;
  if (!prompt) return { state, events: [], error: { message: "No pending prompt" } };

  if (prompt.kind === "discard-to-hand-size") {
    if (optionId === null || !prompt.options.includes(optionId)) {
      return { state, events: [], error: { message: "Must choose one of the offered cards to discard" } };
    }
    const cardId = optionId as InstanceId;
    const destZone = prompt.player === "corp" ? ({ kind: "archives", faceup: false } as const) : ({ kind: "heap" } as const);
    let next = moveCard(state, cardId, destZone);
    next = { ...next, pendingPrompt: null };
    return { state: next, events: [{ kind: "discarded", side: prompt.player, cardId }] };
  }

  if (prompt.kind === "access-trash-decision") {
    if (optionId === null || !prompt.options.includes(optionId)) {
      return { state, events: [], error: { message: "Must choose trash or skip" } };
    }
    const cardId = prompt.source as InstanceId;
    return resolveAccessTrashDecision(state, cardId, optionId);
  }

  return { state, events: [], error: { message: `Unknown prompt kind: ${prompt.kind}` } };
}
