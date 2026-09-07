import { getCard } from "@netrunner/data";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { gainCredits } from "./costs.js";
import { moveCard } from "../state/zones.js";
import type { GameEvent, RuleViolation } from "./types.js";

/**
 * Rezzing a non-ice card (asset/upgrade) is available to the Corp during any
 * paid-ability window on their own turn (CR §5.6.1b/5.6.2a/5.6.3b all say
 * "the Corp may rez non-ice cards"). Ice can *only* be rezzed when approached
 * during a run (CR §11.4) — that lands with the run machine in M4.
 */
export function canRez(state: GameState, cardId: InstanceId): RuleViolation | null {
  if (state.turn.activePlayer !== "corp") return { message: "Only the Corp rezzes cards, on their own turn" };
  const card = state.cards[cardId];
  if (!card) return { message: "Unknown card" };
  if (card.zone.kind !== "server-root") return { message: "Only installed non-ice cards can be rezzed here" };
  if (card.rezzed) return { message: "Already rezzed" };
  const def = getCard(card.code);
  const rezCost = def.typeCode === "asset" || def.typeCode === "upgrade" ? (def.cost ?? 0) : 0;
  if (state.corp.credits < rezCost) return { message: "Cannot afford rez cost" };
  return null;
}

export function applyRez(state: GameState, cardId: InstanceId): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canRez(state, cardId);
  if (violation) return { state, events: [], error: violation };
  const card = state.cards[cardId]!;
  const def = getCard(card.code);
  const rezCost = def.typeCode === "asset" || def.typeCode === "upgrade" ? (def.cost ?? 0) : 0;
  let next = gainCredits(state, "corp", -rezCost);
  next = { ...next, cards: { ...next.cards, [cardId]: { ...card, rezzed: true } } };
  return { state: next, events: [{ kind: "rezzed", cardId }] };
}

export function canScore(state: GameState, cardId: InstanceId): RuleViolation | null {
  if (state.turn.activePlayer !== "corp") return { message: "Only the Corp scores agendas" };
  const card = state.cards[cardId];
  if (!card) return { message: "Unknown card" };
  if (card.zone.kind !== "server-root") return { message: "Agenda must be installed to be scored" };
  const def = getCard(card.code);
  if (def.typeCode !== "agenda") return { message: "Only agendas can be scored" };
  if (card.counters.advancement < def.advancementCost) {
    return { message: `Needs ${def.advancementCost} advancement tokens, has ${card.counters.advancement}` };
  }
  return null;
}

export function applyScore(state: GameState, cardId: InstanceId): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canScore(state, cardId);
  if (violation) return { state, events: [], error: violation };
  const card = state.cards[cardId]!;
  const def = getCard(card.code);
  if (def.typeCode !== "agenda") throw new Error("unreachable: canScore already checked typeCode");
  let next = moveCard(state, cardId, { kind: "corp-score" });
  next = {
    ...next,
    cards: { ...next.cards, [cardId]: { ...next.cards[cardId]!, rezzed: true, facedown: false } },
    corp: { ...next.corp, agendaPoints: next.corp.agendaPoints + def.agendaPoints },
  };
  return { state: next, events: [{ kind: "scored", cardId, agendaPoints: def.agendaPoints }] };
}
