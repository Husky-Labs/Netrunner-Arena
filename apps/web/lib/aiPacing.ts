import type { Action } from "@netrunner/engine";

/**
 * How long each of the AI's moves stays on screen before the next one
 * (`scheduleNextAiStep` in the store). A move that puts a card in front of
 * the player holds longest, a click spent on something with nothing to show
 * a little less, and bookkeeping (answering a prompt, moving a run along)
 * least. The player picks the overall pace in the ⚙ menu.
 */

export type AiSpeed = "slow" | "normal" | "fast";

export const AI_SPEEDS: readonly AiSpeed[] = ["slow", "normal", "fast"];

const SPEED_FACTOR: Record<AiSpeed, number> = { slow: 1.6, normal: 1, fast: 0.45 };

/** A move whose card `AiReveal` shows large. */
const REVEAL_HOLD_MS = 2200;
/** A click spent on something with no card to show: a credit, a draw, a face-down install, an advance. */
const CLICK_HOLD_MS = 1500;
/** Everything else, inside a run included: the run scene paces itself on the camera. */
const MINOR_HOLD_MS = 800;
/** The "Corp's turn" banner, before the AI's first move of its turn. */
export const TURN_BANNER_MS = 1500;
/** Before the AI's first move in reply to the player's, when no banner is up. */
const LEAD_MS = 600;

const CLICK_ACTIONS: ReadonlySet<Action["type"]> = new Set([
  "click-credit",
  "click-draw",
  "click-install",
  "click-advance",
  "click-purge",
  "click-trash-resource",
  "click-remove-tag",
  "run",
]);

export function scaleForSpeed(ms: number, speed: AiSpeed): number {
  return Math.round(ms * SPEED_FACTOR[speed]);
}

/** How long a revealed AI move holds the screen. `revealed`: its card is shown large. `inRun`: it happened during a run. */
export function aiStepHoldMs(action: Action, { revealed, inRun }: { revealed: boolean; inRun: boolean }, speed: AiSpeed): number {
  const base = inRun ? MINOR_HOLD_MS : revealed ? REVEAL_HOLD_MS : CLICK_ACTIONS.has(action.type) ? CLICK_HOLD_MS : MINOR_HOLD_MS;
  return scaleForSpeed(base, speed);
}

/** The wait before the AI's first move after something else changed the table: the turn banner's length if its turn just began, a short lead otherwise. */
export function aiLeadMs(bannerShowing: boolean, speed: AiSpeed): number {
  return scaleForSpeed(bannerShowing ? TURN_BANNER_MS : LEAD_MS, speed);
}
