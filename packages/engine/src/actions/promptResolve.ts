import type { Effect } from "../effects/types.js";
import { resolveEffect } from "../effects/resolve.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { moveCard } from "../state/zones.js";
import { resolveAccessTrashDecision } from "../phases/breach.js";
import type { GameEvent, RuleViolation } from "./types.js";

/**
 * Resolves the pending prompt. Three kinds exist:
 * - "discard-to-hand-size" (CR §5.5.4c) — one card discarded per response;
 *   the phase machine (`advance`) re-issues the prompt if more discards are
 *   still needed, since hand size vs. max hand size is recomputed each time
 *   rather than tracked as a counter.
 * - "access-trash-decision" (CR §7.2.2, M4) — pay-to-trash during a breach.
 * - "effect-choice" (spec §6.6, generalized) — a genuine choice among
 *   qualitatively different `Effect`s (see effects/types.ts's `choice`).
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

  if (prompt.kind === "effect-choice" || prompt.kind === "effect-choice-subroutine") {
    const options = prompt.options as readonly { id: string; effect: Effect }[];
    const chosen = options.find((o) => o.id === optionId);
    if (!chosen) return { state, events: [], error: { message: "Must choose one of the offered options" } };

    const context = prompt.source ? { selfId: prompt.source } : {};
    let next: GameState = { ...state, pendingPrompt: null };
    const result = resolveEffect(next, chosen.effect, context);
    next = result.state;
    const events = [...result.events];

    // If this choice paused a subroutine's resolution (a distinct prompt
    // kind — see effects/resolve.ts's EffectContext.midSubroutineResolution)
    // and nothing else is pending, the encounter is over — transition to
    // Movement the same way applyContinueEncounter's own tail does. This
    // assumes the choice was the LAST subroutine needing resolution on
    // this ice; a future card that chains more subroutines after a
    // mid-resolution choice would need this to resume
    // resolveUnbrokenSubroutines from the next index instead — not needed
    // by any card scripted so far (see docs/RULES_QUESTIONS.md).
    if (prompt.kind === "effect-choice-subroutine" && next.run?.phase === "encounter-ice" && next.pendingPrompt === null) {
      next = { ...next, run: { ...next.run, phase: "movement", strengthBoosts: {} } };
    }

    return { state: next, events };
  }

  return { state, events: [], error: { message: `Unknown prompt kind: ${prompt.kind}` } };
}
