import { getCard, type CardCode } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import { evaluateCondition } from "../effects/conditions.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import type { InstallDestination } from "./types.js";

// The install rules shared by the install action and by card effects that
// install (Mutual Favor, Pantograph). Kept apart from install.ts so
// effects/resolve.ts can use them without an import cycle.

type RunnerInstallableType = "program" | "hardware" | "resource";

/** The first active Runner card (rig or identity) offering an unused `providesInstallDiscount` applicable to `typeCode`, if any. */
export function findRunnerInstallDiscountProvider(state: GameState, typeCode: string): InstanceId | null {
  const candidates = [state.runner.identity, ...state.runner.rig.programs, ...state.runner.rig.hardware, ...state.runner.rig.resources];
  for (const id of candidates) {
    const card = state.cards[id];
    if (!card) continue;
    const provided = getCardScript(card.code)?.providesInstallDiscount;
    if (!provided) continue;
    if (provided.cardTypes && !provided.cardTypes.includes(typeCode as RunnerInstallableType)) continue;
    if (card.flags.usedInstallDiscountThisTurn) continue;
    return id;
  }
  return null;
}

/**
 * Credits it takes to install a card (CR §8.5). A Corp agenda, asset or
 * upgrade installs for free: its printed cost is what it takes to rez it.
 * Corp ice costs 1 credit for each piece of ice already protecting the
 * destination server (the install tax), so nothing into a new remote.
 * Without a destination, a Corp card's cheapest install (0) is returned.
 * The Runner pays the printed cost, less any discounts.
 */
export function installCost(state: GameState, cardCode: CardCode, destination?: InstallDestination): number {
  const def = getCard(cardCode);
  if (def.typeCode === "identity") throw new Error("Identities are never installed");
  if (def.typeCode === "agenda") return 0;
  if (def.sideCode === "corp") {
    if (def.typeCode !== "ice" || !destination || "newRemote" in destination) return 0;
    return state.corp.servers[destination.serverId]?.ice.length ?? 0;
  }

  const base = def.cost ?? 0;
  const discount = getCardScript(cardCode)?.installCostDiscount;
  let cost = discount && evaluateCondition(state, discount.condition) ? Math.max(0, base - discount.amount) : base;
  const providerId = findRunnerInstallDiscountProvider(state, def.typeCode);
  if (providerId) {
    const provided = getCardScript(state.cards[providerId]!.code)!.providesInstallDiscount!;
    cost = Math.max(0, cost - provided.amount);
  }
  return cost;
}

/** Deducts the Runner's install cost for `cardCode` and uses up the once-per-turn discount it relied on, if any. */
export function payRunnerInstallCredits(state: GameState, cardCode: CardCode): GameState {
  const cost = installCost(state, cardCode);
  const providerId = findRunnerInstallDiscountProvider(state, getCard(cardCode).typeCode);
  let next: GameState = { ...state, runner: { ...state.runner, credits: state.runner.credits - cost } };
  if (providerId) {
    const provider = next.cards[providerId]!;
    next = { ...next, cards: { ...next.cards, [providerId]: { ...provider, flags: { ...provider.flags, usedInstallDiscountThisTurn: true } } } };
  }
  return next;
}

/** Whether the Runner has enough free memory units for `cardCode`. Only programs use memory. */
export function hasMemoryFor(state: GameState, cardCode: CardCode): boolean {
  const def = getCard(cardCode);
  if (def.typeCode !== "program") return true;
  return (def.memoryCost ?? 0) <= state.runner.memoryUnits.available - state.runner.memoryUnits.used;
}

/** "Limit 1 console per player": true when `cardCode` is a console and the Runner already has one installed. */
export function breaksConsoleLimit(state: GameState, cardCode: CardCode): boolean {
  if (!getCard(cardCode).subtypes.includes("Console")) return false;
  return state.runner.rig.hardware.some((id) => getCard(state.cards[id]!.code).subtypes.includes("Console"));
}
