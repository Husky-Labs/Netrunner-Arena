import { getCard, type CardCode } from "@netrunner/data";
import type { GameEvent } from "../actions/types.js";
import { resolveEffect } from "../effects/resolve.js";
import { ownerOfZone } from "../state/card.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import type { PlayerView } from "../state/view.js";
import { checkWinConditions } from "./turn.js";

/** What uniqueness needs of the table; both `GameState` and a `PlayerView` have it. */
type Table = Pick<GameState, "corp" | "runner"> & { cards: Record<InstanceId, { code: CardCode | null; rezzed: boolean }> };

/**
 * Installed or scored cards that are active (CR §1.8.3a): the Runner's rig,
 * the Corp's rezzed installed cards and its score area. Identities are left
 * out; a player never has two.
 */
function activeIds(table: Table): InstanceId[] {
  const rezzed = Object.values(table.corp.servers)
    .flatMap((s) => [...s.ice, ...s.root])
    .filter((id) => table.cards[id]?.rezzed);
  const rig = table.runner.rig;
  return [...rezzed, ...table.corp.scoreArea, ...rig.programs, ...rig.hardware, ...rig.resources];
}

/**
 * The active card with the same title as unique `cardId` that installing
 * (Runner) or rezzing (Corp) `cardId` would trash at the next checkpoint
 * (CR §10.1.1), or null. Reads only what `view` shows, so the bots and the
 * UI can use it.
 */
export function activeUniqueCopy(view: PlayerView, cardId: InstanceId): InstanceId | null {
  const code = view.cards[cardId]?.code;
  if (!code) return null;
  const def = getCard(code);
  if (!def.uniqueness) return null;
  return activeIds(view).find((id) => id !== cardId && view.cards[id]?.code && getCard(view.cards[id]!.code!).title === def.title) ?? null;
}

const ACTIVATION_EVENTS: ReadonlySet<string> = new Set(["installed", "rezzed", "scored"]);

/** The copy that became active last: the latest of `events` to install, rez or score one, else the last copy listed (a rig lists cards in install order). */
function newestCopy(copies: readonly InstanceId[], events: readonly GameEvent[]): InstanceId {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]!;
    if (ACTIVATION_EVENTS.has(event.kind) && copies.includes(event.cardId as InstanceId)) return event.cardId as InstanceId;
  }
  return copies[copies.length - 1]!;
}

/**
 * CR §10.3.1d: "If 2 or more unique (◆) cards with the same name are
 * active, for each such name, all of those cards except the one that became
 * active most recently are trashed." (CR §10.1.1: this trash can't be
 * prevented.) The older copies go through the normal trash, so the log and
 * triggers see a `trashed` event, marked `unique`.
 */
export function trashDuplicateUniques(state: GameState, events: readonly GameEvent[]): { state: GameState; events: GameEvent[] } {
  const copiesByTitle = new Map<string, InstanceId[]>();
  for (const id of activeIds(state)) {
    const def = getCard(state.cards[id]!.code);
    if (!def.uniqueness) continue;
    copiesByTitle.set(def.title, [...(copiesByTitle.get(def.title) ?? []), id]);
  }

  let next = state;
  const trashed: GameEvent[] = [];
  for (const copies of copiesByTitle.values()) {
    if (copies.length < 2) continue;
    const newest = newestCopy(copies, events);
    for (const id of copies) {
      if (id === newest) continue;
      const owner = ownerOfZone(next.cards[id]!.zone);
      const result = resolveEffect(next, { kind: "applyCardAction", cardId: id, action: { kind: "trash" }, side: owner });
      next = result.state;
      trashed.push(...result.events.map((e) => (e.kind === "trashed" ? { ...e, unique: true } : e)));
    }
  }
  return { state: next, events: trashed };
}

/**
 * The checkpoint steps the engine models (CR §10.3.1c–d), run by `apply`
 * after an action or prompt answer and again after its triggers and phase
 * advances: duplicate unique cards are trashed, then the win is checked.
 * `events` is everything that has happened so far in this `apply`.
 */
export function checkpoint(state: GameState, events: readonly GameEvent[]): { state: GameState; events: GameEvent[] } {
  const unique = trashDuplicateUniques(state, events);
  return { state: checkWinConditions(unique.state), events: unique.events };
}
