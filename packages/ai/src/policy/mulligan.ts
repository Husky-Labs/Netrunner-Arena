import { getCard, type CardCode } from "@netrunner/data";
import { KEEP_HAND, TAKE_MULLIGAN, view, type Action, type GameState, type PlayerView, type Side } from "@netrunner/engine";
import { isEconomy } from "../cardFacts.js";

/**
 * The bots' mulligan rule (CR §1.6.6), read from `side`'s own view of its
 * hand: the Corp redraws a hand with no ice and no economy, the Runner one
 * with no icebreaker and no economy. Otherwise they keep.
 */
export function wantsMulligan(playerView: PlayerView, side: Side): boolean {
  const hand = side === "corp" ? playerView.corp.hq : playerView.runner.grip;
  const codes = hand.map((id) => playerView.cards[id]?.code).filter((code): code is CardCode => !!code);
  if (codes.some((code) => isEconomy(code, side))) return false;
  return side === "corp" ? !codes.some((code) => getCard(code).typeCode === "ice") : !codes.some((code) => getCard(code).subtypes.includes("Icebreaker"));
}

/** The bot's answer to its own mulligan prompt, or null when none is up. */
export function mulliganAction(state: GameState, side: Side, actions: readonly Action[]): Action | null {
  const playerView = view(state, side);
  if (playerView.pendingPrompt?.kind !== "mulligan" || playerView.pendingPrompt.player !== side) return null;
  const optionId = wantsMulligan(playerView, side) ? TAKE_MULLIGAN : KEEP_HAND;
  return actions.find((action) => action.type === "resolve-prompt" && action.optionId === optionId) ?? null;
}
