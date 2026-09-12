import { getCard } from "@netrunner/data";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { canAfford, gainCredits, payClickCredit } from "./costs.js";
import { moveCard } from "../state/zones.js";
import type { GameEvent, RuleViolation } from "./types.js";

const SCORE_COST = { clicks: 1, credits: 0 };

/** `state` is used only for ice: `RunState.rezCostModifier` (e.g. Tread Lightly: "+3 credits to rez any ice during this run") applies to ice rez cost specifically, per its printed text. */
export function rezCostOf(state: GameState, def: ReturnType<typeof getCard>): number {
  if (def.typeCode === "ice") return Math.max(0, (def.cost ?? 0) + (state.run?.rezCostModifier ?? 0));
  if (def.typeCode === "asset" || def.typeCode === "upgrade") return def.cost ?? 0;
  return 0;
}

/**
 * Rezzing a non-ice card (asset/upgrade) is available to the Corp during any
 * paid-ability window on their own turn (CR §5.6.1b/5.6.2a/5.6.3b all say
 * "the Corp may rez non-ice cards"). Ice can *only* be rezzed when approached
 * during a run (CR §11.4) — modeled here as: the card must be the ice
 * currently being approached in an active run.
 */
export function canRez(state: GameState, cardId: InstanceId): RuleViolation | null {
  const card = state.cards[cardId];
  if (!card) return { message: "Unknown card" };
  if (card.rezzed) return { message: "Already rezzed" };
  const def = getCard(card.code);

  if (card.zone.kind === "server-root") {
    if (state.turn.activePlayer !== "corp") return { message: "Only the Corp rezzes cards, on their own turn" };
  } else if (card.zone.kind === "server-ice") {
    if (state.run?.phase !== "approach-ice") return { message: "Ice can only be rezzed while it's being approached" };
    const server = state.corp.servers[state.run.attackedServer];
    const approached = server?.ice[state.run.approachIndex];
    if (approached !== cardId) return { message: "This isn't the ice currently being approached" };
  } else {
    return { message: "Only installed cards can be rezzed" };
  }

  if (state.corp.credits < rezCostOf(state, def)) return { message: "Cannot afford rez cost" };
  return null;
}

export function applyRez(state: GameState, cardId: InstanceId): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canRez(state, cardId);
  if (violation) return { state, events: [], error: violation };
  const card = state.cards[cardId]!;
  const def = getCard(card.code);
  let next = gainCredits(state, "corp", -rezCostOf(state, def));
  next = { ...next, cards: { ...next.cards, [cardId]: { ...card, rezzed: true } } };
  return { state: next, events: [{ kind: "rezzed", cardId }] };
}

export function canScore(state: GameState, cardId: InstanceId): RuleViolation | null {
  if (state.turn.activePlayer !== "corp") return { message: "Only the Corp scores agendas" };
  if (state.corp.cannotScoreThisTurn) return { message: "Cannot score agendas for the remainder of this turn" };
  const card = state.cards[cardId];
  if (!card) return { message: "Unknown card" };
  if (card.zone.kind !== "server-root") return { message: "Agenda must be installed to be scored" };
  const def = getCard(card.code);
  if (def.typeCode !== "agenda") return { message: "Only agendas can be scored" };
  if (card.counters.advancement < def.advancementCost) {
    return { message: `Needs ${def.advancementCost} advancement tokens, has ${card.counters.advancement}` };
  }
  if (!canAfford(state, "corp", SCORE_COST)) return { message: "Cannot afford to score (requires 1 click)" };
  return null;
}

export function applyScore(state: GameState, cardId: InstanceId): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canScore(state, cardId);
  if (violation) return { state, events: [], error: violation };
  const card = state.cards[cardId]!;
  const def = getCard(card.code);
  if (def.typeCode !== "agenda") throw new Error("unreachable: canScore already checked typeCode");
  const sourceServerId = card.zone.kind === "server-root" ? card.zone.serverId : null;
  let next = payClickCredit(state, "corp", SCORE_COST);
  next = moveCard(next, cardId, { kind: "corp-score" });
  next = {
    ...next,
    cards: { ...next.cards, [cardId]: { ...next.cards[cardId]!, rezzed: true, facedown: false } },
    corp: {
      ...next.corp,
      agendaPoints: next.corp.agendaPoints + def.agendaPoints,
      agendaPointsScoredThisTurn: next.corp.agendaPointsScoredThisTurn + def.agendaPoints,
    },
  };
  return { state: next, events: [{ kind: "scored", cardId, agendaPoints: def.agendaPoints, serverId: sourceServerId }] };
}
