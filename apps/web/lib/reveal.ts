import { view, type GameState, type InstanceId, type PlayerView, type Side } from "@netrunner/engine";

/**
 * `side`'s view of a finished game with every card's identity shown: the
 * other side's hand and face-down installs, for looking over the final
 * table. Before the game ends it's exactly `view()`. The engine's redaction
 * is untouched; this is only for the human's screen, and the bots never see
 * it (they read `view()` in the store).
 */
export function revealedView(state: GameState, side: Side): PlayerView {
  const redacted = view(state, side);
  if (state.winner === null) return redacted;
  const cards = { ...redacted.cards };
  for (const id of Object.keys(cards) as InstanceId[]) {
    cards[id] = { ...cards[id]!, code: state.cards[id]!.code };
  }
  return { ...redacted, cards };
}
