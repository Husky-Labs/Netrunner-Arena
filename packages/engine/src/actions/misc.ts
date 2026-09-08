import { getCard, type CardCode } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { moveCard } from "../state/zones.js";
import { canAfford, payClickCredit } from "./costs.js";
import type { GameEvent, RuleViolation } from "./types.js";

const ADVANCE_COST = { clicks: 1, credits: 1 };
const TRASH_RESOURCE_COST = { clicks: 1, credits: 2 };
const REMOVE_TAG_COST = { clicks: 1, credits: 2 };
const PURGE_COST = { clicks: 3, credits: 0 };

function isInstalledCorpCard(state: GameState, cardId: InstanceId): boolean {
  const card = state.cards[cardId];
  return !!card && (card.zone.kind === "server-ice" || card.zone.kind === "server-root");
}

/** CR §5.2.6f: only agendas, and cards whose text says "you can advance this", are legal advance targets. */
function isAdvanceable(cardCode: CardCode): boolean {
  return getCard(cardCode).typeCode === "agenda" || getCardScript(cardCode)?.canBeAdvanced === true;
}

export function canAdvance(state: GameState, cardId: InstanceId): RuleViolation | null {
  if (!isInstalledCorpCard(state, cardId)) return { message: "Can only advance an installed Corp card" };
  if (!isAdvanceable(state.cards[cardId]!.code)) return { message: "This card cannot be advanced" };
  if (!canAfford(state, "corp", ADVANCE_COST)) return { message: "Cannot afford to advance" };
  return null;
}

export function applyAdvance(
  state: GameState,
  cardId: InstanceId
): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canAdvance(state, cardId);
  if (violation) return { state, events: [], error: violation };
  let next = payClickCredit(state, "corp", ADVANCE_COST);
  const card = next.cards[cardId]!;
  const previousAdvancementCount = card.counters.advancement;
  next = { ...next, cards: { ...next.cards, [cardId]: { ...card, counters: { ...card.counters, advancement: previousAdvancementCount + 1 } } } };
  return { state: next, events: [{ kind: "advanced", cardId, previousAdvancementCount }] };
}

export function canTrashResource(state: GameState, targetId: InstanceId): RuleViolation | null {
  if (state.runner.tags <= 0) return { message: "Runner must be tagged (CR §5.2.6g)" };
  const card = state.cards[targetId];
  if (!card || card.zone.kind !== "rig-resource") return { message: "Target must be an installed resource" };
  if (!canAfford(state, "corp", TRASH_RESOURCE_COST)) return { message: "Cannot afford to trash" };
  return null;
}

export function applyTrashResource(
  state: GameState,
  targetId: InstanceId
): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canTrashResource(state, targetId);
  if (violation) return { state, events: [], error: violation };
  let next = payClickCredit(state, "corp", TRASH_RESOURCE_COST);
  next = moveCard(next, targetId, { kind: "heap" });
  return { state: next, events: [{ kind: "trashed", side: "runner", cardId: targetId, by: "corp" }] };
}

export function canRemoveTag(state: GameState): RuleViolation | null {
  if (state.runner.tags <= 0) return { message: "No tags to remove" };
  if (!canAfford(state, "runner", REMOVE_TAG_COST)) return { message: "Cannot afford to remove a tag" };
  return null;
}

export function applyRemoveTag(state: GameState): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canRemoveTag(state);
  if (violation) return { state, events: [], error: violation };
  const next = payClickCredit(state, "runner", REMOVE_TAG_COST);
  return {
    state: { ...next, runner: { ...next.runner, tags: next.runner.tags - 1 } },
    events: [{ kind: "tag-removed" }],
  };
}

export function canPurge(state: GameState): RuleViolation | null {
  if (!canAfford(state, "corp", PURGE_COST)) return { message: "Cannot afford to purge (3 clicks)" };
  return null;
}

/** Removes every virus counter in the game (CR §10.1.2) — the Corp's 3-click basic action. */
export function applyPurge(state: GameState): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canPurge(state);
  if (violation) return { state, events: [], error: violation };
  let next = payClickCredit(state, "corp", PURGE_COST);
  const cards = { ...next.cards };
  let purgedAny = false;
  for (const id of Object.keys(cards) as InstanceId[]) {
    const card = cards[id]!;
    if (card.counters.virus > 0) {
      cards[id] = { ...card, counters: { ...card.counters, virus: 0 } };
      purgedAny = true;
    }
  }
  if (purgedAny) next = { ...next, cards };
  return { state: next, events: [{ kind: "purged" }] };
}
