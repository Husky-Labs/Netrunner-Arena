import type { EffectContext } from "../effects/conditions.js";
import type { Effect } from "../effects/types.js";
import type { InstanceId } from "./ids.js";
import type { Side } from "./side.js";

/**
 * Prompts are state, not callbacks (spec §6.6). When the engine needs a
 * decision from a player it sets `state.pendingPrompt`; `legalActions` then
 * returns only the responses to that prompt, and `apply` consumes the
 * response and continues resolution. No card script may ever `await`
 * anything — this is what keeps the engine serializable and replayable.
 *
 * `kind` says how to read `options`: "discard-to-hand-size" and
 * "carnivore-grip-cost" list card ids; "access-trash-decision" and
 * "mulligan" (`phases/mulligan.ts`) list option names; "effect-choice" and "choose-card" (and their "-subroutine"
 * variants, raised while an ice's subroutines are resolving) list
 * `{ id, label, effect }`; "access-order" lists `{ id, label }`, a root
 * card's id or `ACCESS_ORDER_DECK_OPTION`.
 */
export interface Prompt {
  player: Side;
  kind: string;
  options: readonly unknown[];
  min: number;
  /** For "carnivore-grip-cost" and "discard-to-hand-size", how many more cards are still owed (each response still takes one). */
  max: number;
  source: InstanceId | null;
  /** What's being asked, for the prompt's heading — e.g. "Sprint: choose a card from HQ to shuffle into R&D". */
  text?: string;
  /** For a "choose-card" prompt raised by `chooseCards`: what happens to each chosen card (a `CardAction` kind, e.g. "trash"). */
  cardAction?: string;
  /** For a "choose-card" prompt raised by `chooseCards`: how many more cards it may still ask for, this one included. Absent when a condition ends the choosing instead. */
  picksLeft?: number;
  /**
   * Only on an effect prompt (`isEffectPrompt`): how resolution carries on
   * once it's answered. The chosen option's effect resolves with `context`,
   * the context of the effect that asked (so a trigger's event card and
   * server survive the question), and then `then`, the steps of any
   * enclosing `sequence` that came after the step that asked. `view()`
   * leaves it out.
   */
  resume?: { context: EffectContext; then?: Effect };
}

const EFFECT_PROMPT_KINDS: ReadonlySet<string> = new Set(["effect-choice", "effect-choice-subroutine", "choose-card", "choose-card-subroutine"]);

/** Whether the prompt's options are `{ id, label, effect }`, so answering one resolves that option's effect. */
export function isEffectPrompt(prompt: Prompt): boolean {
  return EFFECT_PROMPT_KINDS.has(prompt.kind);
}
