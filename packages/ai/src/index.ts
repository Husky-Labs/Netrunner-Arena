export * from "./types.js";
export * from "./eval.js";
export * from "./bot.js";
export { chooseCorpAction } from "./policy/corp.js";
export { chooseRunnerAction, knownLethalDamage } from "./policy/runner.js";
export { mulliganAction, wantsMulligan } from "./policy/mulligan.js";

import type { Action, GameState, RngState, Side } from "@netrunner/engine";
import { chooseCorpAction } from "./policy/corp.js";
import { chooseRunnerAction } from "./policy/runner.js";
import type { Difficulty } from "./types.js";

/** Top-level entry point: dispatches to the side-appropriate policy (spec §9.3). */
export function chooseGameAction(
  state: GameState,
  side: Side,
  actions: readonly Action[],
  difficulty: Difficulty,
  botRng: RngState
): { action: Action; botRng: RngState } {
  return side === "corp"
    ? chooseCorpAction(state, actions, difficulty, botRng)
    : chooseRunnerAction(state, actions, difficulty, botRng);
}
