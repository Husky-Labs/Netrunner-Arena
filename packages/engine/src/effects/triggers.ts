import { getCardScript } from "../cards/registry.js";
import type { GameEvent } from "../actions/types.js";
import type { GameState } from "../state/game.js";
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

/**
 * Fires every matching TriggeredAbility for each event just produced (spec
 * §6.6). Simultaneous triggers are ordered active-player-first (CR §9.12.1);
 * within a side, in card-id order — good enough until a real scenario needs
 * player-chosen ordering. Bounded to avoid a runaway trigger->event->trigger
 * cycle from a scripting bug.
 */
export function fireTriggers(state: GameState, newEvents: readonly GameEvent[]): { state: GameState; events: GameEvent[] } {
  let current = state;
  const allEvents: GameEvent[] = [];
  const queue = [...newEvents];
  let iterations = 0;

  while (queue.length > 0) {
    if (++iterations > 1000) throw new Error("fireTriggers: exceeded iteration bound — likely a trigger cycle");
    const event = queue.shift()!;
    const sideOrder: Side[] = current.turn.activePlayer === "corp" ? ["corp", "runner"] : ["runner", "corp"];

    for (const owner of sideOrder) {
      for (const cardId of activeCardIds(current, owner)) {
        const card = current.cards[cardId];
        if (!card) continue;
        const script = getCardScript(card.code);
        for (const trigger of script?.triggers ?? []) {
          if (trigger.window !== event.kind) continue;
          if (trigger.side && trigger.side !== owner) continue;
          if (trigger.matchEvent && !matchesEvent(event, trigger.matchEvent, cardId)) continue;
          const usedFlag = `usedTrigger:${trigger.window}`;
          if (trigger.once === "turn" && card.flags[usedFlag]) continue;

          const eventCardId = typeof event["cardId"] === "string" ? (event["cardId"] as InstanceId) : undefined;
          const eventServerId = typeof event["serverId"] === "string" ? (event["serverId"] as ServerId) : undefined;
          const eventAccessCount = typeof event["accessCount"] === "number" ? event["accessCount"] : undefined;
          const context = {
            selfId: cardId,
            ...(eventCardId ? { eventCardId } : {}),
            ...(eventServerId ? { eventServerId } : {}),
            ...(eventAccessCount !== undefined ? { eventAccessCount } : {}),
          };
          if (trigger.condition && !evaluateCondition(current, trigger.condition, context)) continue;
          const result = resolveEffect(current, trigger.effect, context);
          current = result.state;
          allEvents.push(...result.events);
          queue.push(...result.events);
          if (trigger.once === "turn") {
            current = updateCard(current, cardId, (c) => ({ ...c, flags: { ...c.flags, [usedFlag]: true } }));
          }
          // A trigger's effect can pause on a genuine player choice (spec
          // §6.6) — stop dispatching further queued triggers until it's
          // answered, rather than racing ahead as if nothing were pending.
          if (current.pendingPrompt !== null) return { state: current, events: allEvents };
        }
      }
    }
  }

  return { state: current, events: allEvents };
}
