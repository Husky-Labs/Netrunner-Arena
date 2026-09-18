import { getCard } from "@netrunner/data";
import type { GameEvent } from "../actions/types.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { moveCard } from "../state/zones.js";
import { nextInt } from "../util/rng.js";
import { selfCounters, type EffectContext } from "./conditions.js";
import { endRun } from "./runs.js";
import type { Effect } from "./types.js";

/**
 * Damage (CR §10.4): trashes `amount` cards chosen at RANDOM from the
 * Runner's grip. If the grip has fewer cards than the damage dealt, the
 * whole grip is trashed and the Runner is flatlined immediately (spec §5.4)
 * — a continuous state check, not deferred to a phase boundary. Every
 * trashed card gets its own event, then a `damage` event sums it up for the
 * log: the kind and amount, the card that dealt it, and what was trashed
 * (none when the grip was already empty). The source's code rides along
 * because a trap accessed in a remote goes back to being unrezzed, and every
 * card that deals damage was visible to both players when it did.
 */
function dealDamage(state: GameState, amount: number, damageType: "net" | "meat", context: EffectContext): { state: GameState; events: GameEvent[] } {
  if (amount <= 0) return { state, events: [] };
  const flatlined = amount > state.runner.grip.length;
  let current = state;
  const events: GameEvent[] = [];
  let remaining = [...state.runner.grip];
  const toTrash = Math.min(amount, remaining.length);
  const trashed: InstanceId[] = [];
  for (let i = 0; i < toTrash; i++) {
    const draw = nextInt(current.rng, remaining.length);
    current = { ...current, rng: draw.state };
    const cardId = remaining[draw.value]!;
    remaining = remaining.filter((id) => id !== cardId);
    current = moveCard(current, cardId, { kind: "heap" });
    events.push({ kind: "damage-trashed", cardId });
    trashed.push(cardId);
  }
  const source = context.selfId ? state.cards[context.selfId] : undefined;
  events.push({
    kind: "damage",
    damageType,
    amount,
    cardIds: trashed,
    ...(source ? { sourceId: source.id, sourceCode: source.code } : {}),
  });
  if (flatlined) {
    return { state: { ...current, winner: "corp" }, events: [...events, { kind: "flatlined", cause: "damage" }] };
  }
  return { state: current, events };
}

type Handled = Extract<
  Effect,
  {
    kind:
      | "netDamage"
      | "netDamagePerSelfAdvancementCounter"
      | "netDamageEqualToAgendaPointsScoredThisTurn"
      | "netDamageThenEndRunIfOddCost"
      | "meatDamage"
      | "meatDamagePerSelfAdvancementCounter";
  }
>;

/** Net and meat damage (CR §10.4). */
export function resolveDamageEffect(state: GameState, effect: Handled, context: EffectContext): { state: GameState; events: GameEvent[] } {
  switch (effect.kind) {
    case "netDamage":
      return dealDamage(state, effect.amount, "net", context);
    case "netDamagePerSelfAdvancementCounter": {
      const advancement = selfCounters(state, context)?.advancement ?? 0;
      return dealDamage(state, effect.base + advancement, "net", context);
    }
    case "netDamageEqualToAgendaPointsScoredThisTurn":
      return dealDamage(state, state.corp.agendaPointsScoredThisTurn, "net", context);
    case "netDamageThenEndRunIfOddCost": {
      const result = dealDamage(state, effect.amount, "net", context);
      const trashedIds = result.events.filter((e) => e.kind === "damage-trashed").map((e) => e.cardId as InstanceId);
      const oddCostTrashed = trashedIds.some((id) => {
        const card = state.cards[id]; // read from the pre-damage state — the card is in the heap now
        if (!card) return false;
        const def = getCard(card.code);
        const cost = ("cost" in def ? def.cost : null) ?? 0;
        return cost > 0 && cost % 2 === 1;
      });
      if (!oddCostTrashed || result.state.winner !== null) return result;
      const ended = endRun(result.state, false);
      return { state: ended.state, events: [...result.events, ...ended.events] };
    }
    case "meatDamage":
      return dealDamage(state, effect.amount, "meat", context);
    case "meatDamagePerSelfAdvancementCounter": {
      const advancement = selfCounters(state, context)?.advancement ?? 0;
      return dealDamage(state, effect.base + advancement, "meat", context);
    }
  }
}
