import type { Effect } from "../effects/types.js";
import { resolveEffect, type EffectContext } from "../effects/resolve.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { moveCard } from "../state/zones.js";
import { resolveAccessOrder, resolveAccessTrashDecision, resolveCarnivoreGripCost } from "../phases/breach.js";
import { resolveMulligan } from "../phases/mulligan.js";
import { resumeSubroutines } from "../phases/run.js";
import type { GameEvent, RuleViolation } from "./types.js";

/** Prompts whose options are `{ id, label, effect }`: answering one resolves that option's effect. */
const EFFECT_PROMPT_KINDS = new Set(["effect-choice", "effect-choice-subroutine", "choose-card", "choose-card-subroutine"]);

/**
 * Resolves the pending prompt:
 * - "discard-to-hand-size" (CR §5.5.4c) — one card discarded per response;
 *   the phase machine (`advance`) re-issues the prompt if more discards are
 *   still needed, since hand size vs. max hand size is recomputed each time
 *   rather than tracked as a counter.
 * - "access-trash-decision" (CR §7.2.2, M4) — pay-to-trash during a breach.
 * - "carnivore-grip-cost" — one grip card toward Carnivore's cost.
 * - "mulligan" (CR §1.6.6) — keep the opening hand or redraw it.
 * - "access-order" (CR §7.3.4) — the next card a breach accesses.
 * - "effect-choice" / "choose-card" (spec §6.6, generalized) — an option's
 *   effect (see effects/types.ts's `choice` and `chooseCards`). The
 *   "-subroutine" variants were raised by a subroutine; once they're
 *   answered with nothing further to ask, the ice's remaining subroutines
 *   resolve (`resumeSubroutines`).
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

  if (prompt.kind === "mulligan") return resolveMulligan(state, optionId);

  if (prompt.kind === "carnivore-grip-cost") {
    if (optionId === null || !prompt.options.includes(optionId)) {
      return { state, events: [], error: { message: "Must choose a card from the grip" } };
    }
    return resolveCarnivoreGripCost(state, optionId as InstanceId);
  }

  if (prompt.kind === "access-order") {
    if (optionId === null || !(prompt.options as { id: string }[]).some((o) => o.id === optionId)) {
      return { state, events: [], error: { message: "Must choose one of the offered cards to access" } };
    }
    return resolveAccessOrder(state, optionId);
  }

  if (EFFECT_PROMPT_KINDS.has(prompt.kind)) {
    const options = prompt.options as readonly { id: string; effect: Effect }[];
    const chosen = options.find((o) => o.id === optionId);
    if (!chosen) return { state, events: [], error: { message: "Must choose one of the offered options" } };

    const fromSubroutine = prompt.kind.endsWith("-subroutine");
    const context: EffectContext = {
      ...(prompt.source ? { selfId: prompt.source } : {}),
      // A prompt this option raises in turn is still part of the subroutine.
      ...(fromSubroutine ? { midSubroutineResolution: true } : {}),
    };
    let next: GameState = { ...state, pendingPrompt: null };
    const result = resolveEffect(next, chosen.effect, context);
    next = result.state;
    const events = [...result.events];

    if (fromSubroutine && next.pendingPrompt === null && next.winner === null) {
      const resumed = resumeSubroutines(next);
      next = resumed.state;
      events.push(...resumed.events);
    }

    return { state: next, events };
  }

  return { state, events: [], error: { message: `Unknown prompt kind: ${prompt.kind}` } };
}
