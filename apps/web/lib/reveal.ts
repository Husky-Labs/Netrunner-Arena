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
  // `view()` names a card in the opponent's hand, deck or facedown Archives by
  // its place in the pile ("hq-2"), not its instance id, so look those up by position.
  const piles: Record<string, readonly InstanceId[]> =
    side === "runner"
      ? { hq: state.corp.hq, rd: state.corp.rd, "archives-facedown": state.corp.archivesFaceDown }
      : { grip: state.runner.grip, stack: state.runner.stack };
  const realId = (id: InstanceId): InstanceId | undefined => {
    if (state.cards[id]) return id;
    const slot = /^(.+)-(\d+)$/.exec(id);
    return slot ? piles[slot[1]!]?.[Number(slot[2])] : undefined;
  };
  const cards = { ...redacted.cards };
  for (const id of Object.keys(cards) as InstanceId[]) {
    const real = realId(id);
    if (real) cards[id] = { ...cards[id]!, code: state.cards[real]!.code };
  }
  return { ...redacted, cards };
}
