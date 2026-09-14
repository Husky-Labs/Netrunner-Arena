import type { GameEvent } from "../actions/types.js";
import type { ZoneRef } from "./card.js";
import type { GameState } from "./game.js";
import { allocateInstanceId, type InstanceId } from "./ids.js";

/**
 * Instance ids and hidden information (spec §9.1). An id must never let a
 * player follow a card they can't see, so:
 *
 * - Inside the opponent's hand, deck or facedown Archives — the piles whose
 *   cards a player can't tell apart — `view()` lists cards by their place in
 *   the pile (`hq-0`, `rd-3`), never by id. A card seen on access, or seen
 *   before it went into the pile, can't be picked out of it or followed
 *   through a shuffle.
 * - A card installed facedown straight out of one of those piles gets a fresh
 *   id (`rekeyFacedownInstalls`). Otherwise its id would tie it to what was
 *   seen of it before — an `accessed` event, an earlier time face up in
 *   Archives, or just the order ids were dealt in. From then on it keeps that
 *   id while it stays on the table, where its place is public.
 *
 * Face-up and installed cards, and a player's own cards, keep their ids.
 */

/** A hand, a deck, or facedown Archives. */
export function isHiddenPile(zone: ZoneRef): boolean {
  switch (zone.kind) {
    case "hq":
    case "rd":
    case "grip":
    case "stack":
      return true;
    case "archives":
      return !zone.faceup;
    default:
      return false;
  }
}

/**
 * `value` with every id in `renames` replaced, wherever it appears — as a
 * string or as an object key. Parts with nothing to replace are returned as
 * they are. GameState is plain JSON, so this reaches every reference.
 */
export function replaceIds<T>(value: T, renames: ReadonlyMap<string, string>): T {
  if (typeof value === "string") return (renames.get(value) ?? value) as T;
  if (Array.isArray(value)) {
    let changed = false;
    const items = value.map((item: unknown) => {
      const replaced = replaceIds(item, renames);
      if (replaced !== item) changed = true;
      return replaced;
    });
    return (changed ? items : value) as T;
  }
  if (value !== null && typeof value === "object") {
    let changed = false;
    const entries = Object.entries(value).map(([key, item]) => {
      const newKey = renames.get(key) ?? key;
      const replaced = replaceIds(item, renames);
      if (newKey !== key || replaced !== item) changed = true;
      return [newKey, replaced] as const;
    });
    return (changed ? Object.fromEntries(entries) : value) as T;
  }
  return value;
}

/**
 * Gives a fresh id to each Corp card that went from a hand, deck or facedown
 * Archives to an unrezzed spot on the table between `before` and `after` —
 * the facedown install. Every reference in the state and in `events` follows
 * the rename, so callers of `apply` only ever see the new id. The renamed
 * card moves to the end of `cards`, since its old place in that order would
 * say which id it had.
 */
export function rekeyFacedownInstalls(
  before: GameState,
  after: GameState,
  events: GameEvent[]
): { state: GameState; events: GameEvent[] } {
  if (after.corp.servers === before.corp.servers) return { state: after, events };
  const renames = new Map<string, string>();
  let seq = after.nextInstanceSeq;
  for (const server of Object.values(after.corp.servers)) {
    for (const id of [...server.ice, ...server.root]) {
      const previous = before.cards[id];
      if (!previous || !isHiddenPile(previous.zone) || after.cards[id]!.rezzed) continue;
      const allocated = allocateInstanceId(seq);
      seq = allocated.nextSeq;
      renames.set(id, allocated.id);
    }
  }
  if (renames.size === 0) return { state: after, events };

  const renamed = replaceIds(after, renames);
  const fresh = new Set(renames.values());
  const cards: Record<InstanceId, GameState["cards"][InstanceId]> = {};
  for (const [id, card] of Object.entries(renamed.cards) as [InstanceId, GameState["cards"][InstanceId]][]) {
    if (!fresh.has(id)) cards[id] = card;
  }
  for (const id of fresh) cards[id as InstanceId] = renamed.cards[id as InstanceId]!;
  return { state: { ...renamed, cards, nextInstanceSeq: seq }, events: replaceIds(events, renames) };
}
