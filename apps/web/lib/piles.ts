import type { InstanceId, PlayerView, RedactedCard } from "@netrunner/engine";

/** The discard piles a player can look through: the Runner's Heap and the Corp's Archives. */
export type DiscardPile = "heap" | "archives";

export interface PileContents {
  /** Face-up cards, most recently discarded first. */
  faceUp: RedactedCard[];
  /**
   * Archives' face-down cards, most recently discarded first: readable for
   * the Corp, card backs (`code === null`) for the Runner, exactly as `view()`
   * redacts them. Always empty for the Heap.
   */
  faceDown: RedactedCard[];
}

const newestFirst = (view: PlayerView, ids: readonly InstanceId[]): RedactedCard[] =>
  [...ids]
    .reverse()
    .map((id) => view.cards[id])
    .filter((card): card is RedactedCard => card !== undefined);

/** What's in a pile, as the viewer may see it. Piles grow at the end, so the last card is the newest. */
export function pileContents(view: PlayerView, pile: DiscardPile): PileContents {
  if (pile === "heap") return { faceUp: newestFirst(view, view.runner.heap), faceDown: [] };
  return { faceUp: newestFirst(view, view.corp.archivesFaceUp), faceDown: newestFirst(view, view.corp.archivesFaceDown) };
}

export function pileSize(view: PlayerView, pile: DiscardPile): number {
  return pile === "heap" ? view.runner.heap.length : view.corp.archivesFaceUp.length + view.corp.archivesFaceDown.length;
}

/** "1 card", "12 cards". */
export const cardCount = (n: number) => `${n} card${n === 1 ? "" : "s"}`;
const pileName = (pile: DiscardPile) => (pile === "heap" ? "Heap" : "Archives");

/** The pile's name from the viewer's seat: "your Heap", "the Runner's Heap", "your Archives", "the Corp's Archives". */
function ownedPileName(view: PlayerView, pile: DiscardPile): string {
  const owner = pile === "heap" ? "runner" : "corp";
  if (owner === view.viewer) return `your ${pileName(pile)}`;
  return `the ${owner === "runner" ? "Runner" : "Corp"}'s ${pileName(pile)}`;
}

/** The accessible name of the button that opens a pile: "View your Heap, 12 cards". */
export function pileButtonLabel(view: PlayerView, pile: DiscardPile): string {
  return `View ${ownedPileName(view, pile)}, ${cardCount(pileSize(view, pile))}`;
}

/** The viewer's title: "Heap · 12 cards". */
export function pileHeading(view: PlayerView, pile: DiscardPile): string {
  return `${pileName(pile)} · ${cardCount(pileSize(view, pile))}`;
}

/** The heading over Archives' face-down cards, which says when they're hidden from the viewer. */
export function faceDownHeading(view: PlayerView, count: number): string {
  return view.viewer === "corp" ? `Face down · ${count}` : `Face down · ${count} · hidden from you`;
}
