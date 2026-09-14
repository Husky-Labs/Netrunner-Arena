import { getCardScript } from "../cards/registry.js";
import { ownerOfZone } from "../state/card.js";
import { evaluateCondition } from "../effects/conditions.js";
import { resolveEffect } from "../effects/resolve.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { moveCard, updateCard } from "../state/zones.js";
import { canAfford, payClickCredit } from "./costs.js";
import type { GameEvent, RuleViolation } from "./types.js";

const INSTALLED_ZONE_KINDS = new Set(["server-ice", "server-root", "rig-program", "rig-hardware", "rig-resource"]);

export function canUseAbility(state: GameState, cardId: InstanceId, abilityIndex: number): RuleViolation | null {
  const card = state.cards[cardId];
  if (!card) return { message: "Unknown card" };
  if (!INSTALLED_ZONE_KINDS.has(card.zone.kind)) return { message: "Card is not installed" };
  const owner = ownerOfZone(card.zone);
  // Corp assets/upgrades/ice have no active text while unrezzed (CR §4.3.5);
  // Runner rig cards are always active once installed (no rez concept).
  if (owner === "corp" && !card.rezzed) return { message: "Card is not rezzed" };
  if (state.turn.activePlayer !== owner) return { message: "Not this card's controller's turn" };
  const isActionPhase = state.turn.phase === (owner === "corp" ? "corp-action" : "runner-action");
  if (!isActionPhase) return { message: "Not an action phase" };
  const ability = getCardScript(card.code)?.abilities?.[abilityIndex];
  if (!ability) return { message: "No such ability" };
  const usedFlag = `usedAbility:${abilityIndex}`;
  if (ability.once === "turn" && card.flags[usedFlag]) return { message: "Already used this turn" };
  if (ability.usableWhen && !evaluateCondition(state, ability.usableWhen.condition, { selfId: cardId })) {
    return { message: ability.usableWhen.reason };
  }
  if (!canAfford(state, owner, { clicks: ability.cost.clicks ?? 0, credits: ability.cost.credits ?? 0 })) {
    return { message: "Cannot afford this ability" };
  }
  return null;
}

/** Paid abilities on installed cards (spec §7.1 `abilities`) — e.g. Fermenter's "click, trash: Gain 2 credits per hosted virus counter." */
export function applyUseAbility(
  state: GameState,
  cardId: InstanceId,
  abilityIndex: number
): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canUseAbility(state, cardId, abilityIndex);
  if (violation) return { state, events: [], error: violation };
  const card = state.cards[cardId]!;
  const owner = ownerOfZone(card.zone);
  const ability = getCardScript(card.code)!.abilities![abilityIndex]!;

  let next = payClickCredit(state, owner, { clicks: ability.cost.clicks ?? 0, credits: ability.cost.credits ?? 0 });
  const events: GameEvent[] = [{ kind: "used-ability", cardId, abilityIndex }];
  // Paying a trash cost clears the card's counters; its effect still counts them.
  const lastKnownCounters = card.counters;

  if (ability.cost.trashSelf) {
    const discard = owner === "corp" ? ({ kind: "archives", faceup: true } as const) : ({ kind: "heap" } as const);
    next = moveCard(next, cardId, discard);
  }
  if (ability.cost.removeSelfFromGame) {
    next = moveCard(next, cardId, { kind: "set-aside", side: owner });
  }
  if (ability.once === "turn") {
    next = updateCard(next, cardId, (c) => ({ ...c, flags: { ...c.flags, [`usedAbility:${abilityIndex}`]: true } }));
  }

  const result = resolveEffect(next, ability.effect, { selfId: cardId, lastKnownCounters });
  next = result.state;
  events.push(...result.events);
  return { state: next, events };
}
