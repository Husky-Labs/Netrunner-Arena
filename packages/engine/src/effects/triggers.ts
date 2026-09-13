import { getCardScript } from "../cards/registry.js";
import type { GameEvent } from "../actions/types.js";
import type { GameState, PendingTrigger } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import type { Side } from "../state/side.js";
import { updateCard } from "../state/zones.js";
import { evaluateCondition, resolveEffect } from "./resolve.js";

/**
 * Cards currently active for `side` (spec §6.6/CR §4.3.5 — hand/deck/discard
 * cards are inactive, and so is a face-down/unrezzed Corp asset/upgrade/ice:
 * its triggers and abilities aren't live until it's rezzed). Runner rig
 * cards have no rez concept and are always active once installed.
 */
function activeCardIds(state: GameState, side: Side): InstanceId[] {
  if (side === "corp") {
    const installed = Object.values(state.corp.servers)
      .flatMap((s) => [...s.ice, ...s.root])
      .filter((id) => state.cards[id]?.rezzed);
    return [state.corp.identity, ...installed, ...state.corp.scoreArea];
  }
  const rig = [...state.runner.rig.programs, ...state.runner.rig.hardware, ...state.runner.rig.resources];
  return [state.runner.identity, ...rig, ...state.runner.scoreArea];
}

/**
 * `"$self"` in a filter value resolves to the id of the card whose trigger
 * is being checked — e.g. `{ cardId: "$self" }` for "when THIS agenda is
 * scored" vs. omitting the filter for "whenever AN agenda is scored" (spec:
 * Tāo Salonga). An array filter value is a membership check — e.g.
 * `{ serverId: ["hq", "rd", "archives"] }` for "a successful run on a
 * central server" (Leech).
 */
function matchesEvent(event: GameEvent, filter: Record<string, unknown>, selfId: InstanceId): boolean {
  return Object.entries(filter).every(([key, value]) => {
    if (Array.isArray(value)) return value.includes(event[key]);
    return event[key] === (value === "$self" ? selfId : value);
  });
}

/** Every triggered ability on an active card that responds to `event`, active player's side first (CR §9.12.1), then in card-id order. */
function matchingTriggers(state: GameState, event: GameEvent): PendingTrigger[] {
  const sideOrder: Side[] = state.turn.activePlayer === "corp" ? ["corp", "runner"] : ["runner", "corp"];
  const matches: PendingTrigger[] = [];
  for (const owner of sideOrder) {
    for (const cardId of activeCardIds(state, owner)) {
      const card = state.cards[cardId];
      if (!card) continue;
      (getCardScript(card.code)?.triggers ?? []).forEach((trigger, triggerIndex) => {
        if (trigger.window !== event.kind) return;
        if (trigger.side && trigger.side !== owner) return;
        if (trigger.matchEvent && !matchesEvent(event, trigger.matchEvent, cardId)) return;
        matches.push({ event, cardId, owner, triggerIndex });
      });
    }
  }
  return matches;
}

/** Resolves one matched trigger, if it still applies: its card is still active, its once-per-turn use is unspent, its condition holds. */
function resolveTrigger(state: GameState, pending: PendingTrigger): { state: GameState; events: GameEvent[] } | null {
  const { event, cardId, owner } = pending;
  const card = state.cards[cardId];
  if (!card || !activeCardIds(state, owner).includes(cardId)) return null;
  const trigger = getCardScript(card.code)?.triggers?.[pending.triggerIndex];
  if (!trigger) return null;
  const usedFlag = `usedTrigger:${trigger.window}`;
  if (trigger.once === "turn" && card.flags[usedFlag]) return null;

  const eventCardId = typeof event["cardId"] === "string" ? (event["cardId"] as InstanceId) : undefined;
  const eventServerId = typeof event["serverId"] === "string" ? (event["serverId"] as ServerId) : undefined;
  const eventAccessCount = typeof event["accessCount"] === "number" ? event["accessCount"] : undefined;
  const context = {
    selfId: cardId,
    ...(eventCardId ? { eventCardId } : {}),
    ...(eventServerId ? { eventServerId } : {}),
    ...(eventAccessCount !== undefined ? { eventAccessCount } : {}),
  };
  if (trigger.condition && !evaluateCondition(state, trigger.condition, context)) return null;
  const result = resolveEffect(state, trigger.effect, context);
  let next = result.state;
  if (trigger.once === "turn") {
    next = updateCard(next, cardId, (c) => ({ ...c, flags: { ...c.flags, [usedFlag]: true } }));
  }
  return { state: next, events: result.events };
}

/**
 * Fires every matching TriggeredAbility for each event just produced (spec
 * §6.6), and for any events their effects produce in turn. Simultaneous
 * triggers are ordered active-player-first (CR §9.12.1); within a side, in
 * card-id order — good enough until a real scenario needs player-chosen
 * ordering.
 *
 * A trigger's effect can pause on a player choice. Whenever a prompt is
 * pending, the triggers still to resolve are parked on
 * `state.pendingTriggers` rather than resolved over it, and the next call
 * (every `apply()` makes one) resolves those first. Bounded to avoid a
 * runaway trigger->event->trigger cycle from a scripting bug.
 */
export function fireTriggers(state: GameState, newEvents: readonly GameEvent[]): { state: GameState; events: GameEvent[] } {
  let current: GameState = state.pendingTriggers.length > 0 ? { ...state, pendingTriggers: [] } : state;
  const work: PendingTrigger[] = [...state.pendingTriggers];
  const queue = [...newEvents];
  const allEvents: GameEvent[] = [];
  let iterations = 0;

  for (;;) {
    if (work.length === 0) {
      const event = queue.shift();
      if (!event) break;
      work.push(...matchingTriggers(current, event));
      continue;
    }
    if (current.pendingPrompt !== null) {
      const parked = [...work, ...queue.flatMap((event) => matchingTriggers(current, event))];
      if (parked.length > 0) current = { ...current, pendingTriggers: parked };
      return { state: current, events: allEvents };
    }
    if (++iterations > 1000) throw new Error("fireTriggers: exceeded iteration bound — likely a trigger cycle");
    const result = resolveTrigger(current, work.shift()!);
    if (!result) continue;
    current = result.state;
    allEvents.push(...result.events);
    queue.push(...result.events);
  }

  return { state: current, events: allEvents };
}
