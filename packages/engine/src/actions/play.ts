import { getCard } from "@netrunner/data";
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
  return null;
}

/**
 * Pays the cost, resolves the card's play ability, then trashes it (CR
 * §8.6.1). No card scripts exist until M5 — the play ability resolution is a
 * no-op for now, so this only handles the mechanical cost-pay-and-trash
 * shell that every operation/event goes through regardless of its text.
 */
export function applyPlay(
  state: GameState,
  cardId: InstanceId
): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canPlay(state, cardId);
  if (violation) return { state, events: [], error: violation };
  const card = state.cards[cardId]!;
  const side = state.turn.activePlayer;
  const def = getCard(card.code);
  const cost = def.typeCode === "operation" || def.typeCode === "event" ? (def.cost ?? 0) : 0;
  let next = payClickCredit(state, side, { clicks: CLICK_PLAY_COST.clicks, credits: cost });
  const trashZone = side === "corp" ? ({ kind: "archives", faceup: true } as const) : ({ kind: "heap" } as const);
  next = moveCard(next, cardId, trashZone);
  return { state: next, events: [{ kind: "played", side, cardId }] };
}
