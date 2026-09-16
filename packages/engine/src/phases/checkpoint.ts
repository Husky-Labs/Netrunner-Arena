import { getCard, type CardCode } from "@netrunner/data";
import type { GameEvent } from "../actions/types.js";
import { getCardScript } from "../cards/registry.js";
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

function isConsole(code: CardCode | null | undefined): boolean {
  return !!code && getCard(code).subtypes.includes("Console");
}

/**
 * The Runner's installed consoles. CR §10.1 limits a player to one, and
 * §10.3.1d trashes the rest at a checkpoint exactly as it does duplicate
 * uniques — so installing a second console is legal and replaces the first.
 */
function activeConsoles(table: Table): InstanceId[] {
  return table.runner.rig.hardware.filter((id) => isConsole(table.cards[id]?.code));
}

/**
 * What installing (Runner) or rezzing (Corp) `cardId` would trash at the next
 * checkpoint: an active copy of the same unique card, or the console it
 * replaces. Reads only what `view` shows, so the bots and the UI can use it.
 */
export function supersededByActivating(view: PlayerView, cardId: InstanceId): InstanceId | null {
  const copy = activeUniqueCopy(view, cardId);
  if (copy) return copy;
  if (!isConsole(view.cards[cardId]?.code)) return null;
  return activeConsoles(view).find((id) => id !== cardId) ?? null;
}

/** What installing a card permanently added to the Runner's memory (a console's printed "+1 mu"), which comes off again when it's trashed. */
function permanentMemoryBonus(code: CardCode | null): number {
  const onInstall = code ? getCardScript(code)?.onInstall : undefined;
  return onInstall?.kind === "modifyMaxMemoryUnits" ? onInstall.amount : 0;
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
 * prevented.) The Runner's consoles are one more such group, by CR §10.1's
 * "Limit 1 console per player": a second console installs normally and the
 * older one goes here, so the Runner can swap consoles.
 *
 * The superseded cards go through the normal trash, so the log and triggers
 * see a `trashed` event, marked `unique`. A console's printed "+1 mu" is
 * applied once at install, so trashing it takes that memory back off; the
 * memory its own card used is freed by leaving the rig.
 */
export function trashSupersededCards(state: GameState, events: readonly GameEvent[]): { state: GameState; events: GameEvent[] } {
  const copiesByTitle = new Map<string, InstanceId[]>();
  for (const id of activeIds(state)) {
    const def = getCard(state.cards[id]!.code);
    if (!def.uniqueness) continue;
    copiesByTitle.set(def.title, [...(copiesByTitle.get(def.title) ?? []), id]);
  }

  let next = state;
  const trashed: GameEvent[] = [];
  for (const group of [...copiesByTitle.values(), activeConsoles(state)]) {
    if (group.length < 2) continue;
    const newest = newestCopy(group, events);
    for (const id of group) {
      // Every console here is also unique, so its group may have trashed it already.
      if (id === newest || !activeIds(next).includes(id)) continue;
      const owner = ownerOfZone(next.cards[id]!.zone);
      const memory = permanentMemoryBonus(next.cards[id]!.code);
      const result = resolveEffect(next, { kind: "applyCardAction", cardId: id, action: { kind: "trash" }, side: owner });
      next = result.state;
      trashed.push(...result.events.map((e) => (e.kind === "trashed" ? { ...e, unique: true } : e)));
      if (memory !== 0) {
        const undone = resolveEffect(next, { kind: "modifyMaxMemoryUnits", amount: -memory }, { selfId: id });
        next = undone.state;
        trashed.push(...undone.events);
      }
    }
  }
  return { state: next, events: trashed };
}

/**
 * The checkpoint steps the engine models (CR §10.3.1c–d), run by `apply`
 * after an action or prompt answer and again after its triggers and phase
 * advances: superseded cards (duplicate uniques, a replaced console) are
 * trashed, then the win is checked. `events` is everything that has happened
 * so far in this `apply`.
 */
export function checkpoint(state: GameState, events: readonly GameEvent[]): { state: GameState; events: GameEvent[] } {
  const superseded = trashSupersededCards(state, events);
  return { state: checkWinConditions(superseded.state), events: superseded.events };
}
