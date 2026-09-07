import type { InstanceId } from "./ids.js";
import type { Side } from "./side.js";

/**
 * Prompts are state, not callbacks (spec §6.6). When the engine needs a
 * decision from a player it sets `state.pendingPrompt`; `legalActions` then
 * returns only the responses to that prompt, and `apply` consumes the
 * response and continues resolution. No card script may ever `await`
 * anything — this is what keeps the engine serializable and replayable.
 *
 * This is the minimal shape needed to type GameState in M2. The
 * trigger-window / effect-queue machinery that populates and resolves
 * prompts lands with the turn and run machines (M3/M4).
 */
export interface Prompt {
  player: Side;
  kind: string;
  options: readonly unknown[];
  min: number;
  max: number;
  source: InstanceId | null;
}
