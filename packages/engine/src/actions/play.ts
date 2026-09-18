import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import { cardPool, describeCardPool } from "../effects/cardPool.js";
import { evaluateCondition, resolveEffect } from "../effects/resolve.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { moveCard } from "../state/zones.js";
import { canAfford, payClickCredit } from "./costs.js";
import type { GameEvent, RuleViolation } from "./types.js";

const CLICK_PLAY_COST = { clicks: 1, credits: 0 };

export function canPlay(state: GameState, cardId: InstanceId): RuleViolation | null {
  const card = state.cards[cardId];
  if (!card) return { message: "Unknown card" };
  const side = state.turn.activePlayer;
  const expectedZone = side === "corp" ? "hq" : "grip";
  if (card.zone.kind !== expectedZone) return { message: `${side} can only play from ${expectedZone}` };
  const def = getCard(card.code);
  const expectedType = side === "corp" ? "operation" : "event";
  if (def.typeCode !== expectedType) return { message: `Cannot play a ${def.typeCode} with the play action` };
  const cost = def.typeCode === "operation" || def.typeCode === "event" ? (def.cost ?? 0) : 0;
  if (!canAfford(state, side, { clicks: CLICK_PLAY_COST.clicks, credits: cost })) {
    return { message: "Cannot afford play cost" };
  }
  const script = getCardScript(card.code);
  if (script?.playCondition && !evaluateCondition(state, script.playCondition)) {
    return { message: "This card's play condition isn't met" };
  }
  // A card can't be played without a legal target: an `onPlay` that is
  // itself a required "choose N cards" (Seamless Launch, Retribution) needs
  // at least one card to choose. Conditional text ("if there are any cards
  // in HQ, trash 1" — Hansei Review) nests its choice inside a sequence, so
  // it stays playable.
  const onPlay = script?.onPlay;
  if (onPlay?.kind === "chooseCards" && !onPlay.optional && onPlay.count > 0) {
    if (cardPool(state, onPlay.pool, { selfId: cardId }).length === 0) {
      return { message: `No legal target: needs ${describeCardPool(onPlay.pool)}` };
    }
  }
  return null;
}

/**
 * Pays the cost, resolves the card's play ability (if scripted), then
 * trashes it (CR §8.6.1 — resolve, then trash, in that order). A card with
 * no script (or no `onPlay`) just goes through the cost-pay-and-trash shell.
 */
export function applyPlay(state: GameState, cardId: InstanceId): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canPlay(state, cardId);
  if (violation) return { state, events: [], error: violation };
  const card = state.cards[cardId]!;
  const side = state.turn.activePlayer;
  const def = getCard(card.code);
  const cost = def.typeCode === "operation" || def.typeCode === "event" ? (def.cost ?? 0) : 0;
  let next = payClickCredit(state, side, { clicks: CLICK_PLAY_COST.clicks, credits: cost });
  const events: GameEvent[] = [{ kind: "played", side, cardId }];

  const onPlay = getCardScript(card.code)?.onPlay;
  if (onPlay) {
    const result = resolveEffect(next, onPlay, { selfId: cardId });
    next = result.state;
    events.push(...result.events);
  }

  const trashZone = side === "corp" ? ({ kind: "archives", faceup: true } as const) : ({ kind: "heap" } as const);
  next = moveCard(next, cardId, trashZone);
  return { state: next, events };
}
