import type { EffectContext } from "../effects/conditions.js";
import type { CardAction, Effect } from "../effects/types.js";
import type { InstanceId } from "./ids.js";
import type { Side } from "./side.js";

/**
 * Prompts are state, not callbacks (spec §6.6). When the engine needs a
 * decision from a player it sets `state.pendingPrompt`; `legalActions` then
 * returns only the responses to that prompt, and `apply` consumes the
 * response and continues resolution. No card script may ever `await`
 * anything — this is what keeps the engine serializable and replayable.
 *
 * `kind` says what `options` holds; each answer is a `resolve-prompt` with
 * one option's id (or the option itself, when options are strings).
 */
export type Prompt = CardPrompt | NamedOptionPrompt | EffectPrompt | AccessOrderPrompt;

interface PromptBase {
  player: Side;
  min: number;
  /** For "grip-trash-cost" and "discard-to-hand-size", how many more cards are still owed (each response still takes one). */
  max: number;
  source: InstanceId | null;
  /** What's being asked, for the prompt's heading — e.g. "Sprint: choose a card from HQ to shuffle into R&D". */
  text?: string;
}

/** Choose a card from your own hand: to discard down to hand size, or toward a `trashWhileAccessing` cost (Carnivore). */
export interface CardPrompt extends PromptBase {
  kind: "discard-to-hand-size" | "grip-trash-cost";
  options: readonly InstanceId[];
}

/** Options named by string: pay to trash an accessed card (`AccessTrashOption`), or keep or redraw an opening hand (`phases/mulligan.ts`). */
export interface NamedOptionPrompt extends PromptBase {
  kind: "access-trash-decision" | "mulligan";
  options: readonly string[];
}

/** The option names of an "access-trash-decision" prompt. */
export type AccessTrashOption = "trash" | "trash-with-ability" | "skip";

/** An option whose answer resolves `effect`. */
export interface EffectOption {
  id: string;
  label: string;
  effect: Effect;
}

/**
 * A `choice` between outcomes ("effect-choice") or a `chooseCards` pick
 * ("choose-card", whose option ids are card ids plus "done"). The
 * "-subroutine" kinds were raised while an ice's subroutines resolve, which
 * carry on once they're answered.
 */
export interface EffectPrompt extends PromptBase {
  kind: EffectPromptKind;
  options: readonly EffectOption[];
  /** For "choose-card": what happens to each chosen card. */
  cardAction?: CardAction["kind"];
  /** For "choose-card": how many more cards it may still ask for, this one included. Absent when a condition ends the choosing instead. */
  picksLeft?: number;
  /**
   * How resolution carries on once it's answered. The chosen option's effect
   * resolves with `context`, the context of the effect that asked (so a
   * trigger's event card and server survive the question), and then `then`,
   * the steps of any enclosing `sequence` that came after the step that
   * asked. `view()` leaves it out.
   */
  resume?: { context: EffectContext; then?: Effect };
}

export type EffectPromptKind = "effect-choice" | "effect-choice-subroutine" | "choose-card" | "choose-card-subroutine";

/** The next card a breach accesses: a root card's id, or `ACCESS_ORDER_DECK_OPTION` for the central's own cards. */
export interface AccessOrderPrompt extends PromptBase {
  kind: "access-order";
  options: readonly { id: string; label: string }[];
}

const EFFECT_PROMPT_KINDS: ReadonlySet<string> = new Set<EffectPromptKind>([
  "effect-choice",
  "effect-choice-subroutine",
  "choose-card",
  "choose-card-subroutine",
]);

/** Whether answering the prompt resolves the chosen option's effect. */
export function isEffectPrompt(prompt: Prompt): prompt is EffectPrompt {
  return EFFECT_PROMPT_KINDS.has(prompt.kind);
}
