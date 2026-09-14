import { getCard, type CardCode } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import { evaluateCondition } from "../effects/conditions.js";
import type { GameState } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import { createRemoteServer, moveCard, updateCard, withServer } from "../state/zones.js";
import { payRunnerCredits } from "./costs.js";
import type { GameEvent, InstallDestination, RuleViolation } from "./types.js";

// The install rules shared by the install action and by card effects that
// install (Mutual Favor, Pantograph, Ansel 1.0, Brân 1.0). Kept apart from
// install.ts so effects/resolve.ts can use them without an import cycle.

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
  let next = payRunnerCredits(state, cost);
  if (providerId) {
    const provider = next.cards[providerId]!;
    next = { ...next, cards: { ...next.cards, [providerId]: { ...provider, flags: { ...provider.flags, usedInstallDiscountThisTurn: true } } } };
  }
  return next;
}

/** The memory units a card uses while installed. Only programs use memory. */
export function memoryCostOf(cardCode: CardCode): number {
  const def = getCard(cardCode);
  return def.typeCode === "program" ? (def.memoryCost ?? 0) : 0;
}

/** How many more memory units `cardCode` needs than the Runner has free: 0 when it fits. */
export function memoryShortfall(state: GameState, cardCode: CardCode): number {
  const { available, used } = state.runner.memoryUnits;
  return Math.max(0, memoryCostOf(cardCode) - (available - used));
}

/** Whether the Runner has enough free memory units for `cardCode`. */
export function hasMemoryFor(state: GameState, cardCode: CardCode): boolean {
  return memoryShortfall(state, cardCode) === 0;
}

/** The memory units the Runner would have free after trashing every installed program, hosted ones included. */
export function memoryWithEveryProgramTrashed(state: GameState): number {
  const { available, used } = state.runner.memoryUnits;
  return available - used + state.runner.rig.programs.reduce((total, id) => total + memoryCostOf(state.cards[id]!.code), 0);
}

/**
 * Whether `cardCode` fits, or would once the Runner trashes installed
 * programs to make room. Installing a program, the Runner may first trash
 * any number of installed programs, and must trash enough that it fits
 * (CR §8.5.6c, §3.9.3b); see `installRunnerCard` in effects/resolve.ts.
 */
export function canMakeRoomFor(state: GameState, cardCode: CardCode): boolean {
  return memoryCostOf(cardCode) <= memoryWithEveryProgramTrashed(state);
}

/** "Limit 1 console per player": true when `cardCode` is a console and the Runner already has one installed. */
export function breaksConsoleLimit(state: GameState, cardCode: CardCode): boolean {
  if (!getCard(cardCode).subtypes.includes("Console")) return false;
  return state.runner.rig.hardware.some((id) => getCard(state.cards[id]!.code).subtypes.includes("Console"));
}

/**
 * The agenda or asset already in `serverId`'s root, if any. A remote holds
 * at most one (CR §8.5.2b), so installing another agenda or asset there
 * trashes it (CR §8.5.6; see `installTo` in effects/resolve.ts).
 */
export function agendaOrAssetInRoot(state: GameState, serverId: ServerId): InstanceId | null {
  const root = state.corp.servers[serverId]?.root ?? [];
  return root.find((id) => ["agenda", "asset"].includes(getCard(state.cards[id]!.code).typeCode)) ?? null;
}

/** Why a Corp card can't go into `destination`, whatever it costs; null if it can. */
export function corpDestinationViolation(state: GameState, cardCode: CardCode, destination: InstallDestination): RuleViolation | null {
  if ("newRemote" in destination) return null;
  const server = state.corp.servers[destination.serverId];
  if (!server) return { message: "Unknown destination server" };
  const typeCode = getCard(cardCode).typeCode;
  if ((typeCode === "agenda" || typeCode === "asset") && server.kind !== "remote") {
    return { message: "Agendas/assets install into the root of a remote server (CR §8.5.2b)" };
  }
  return null;
}

/** Everywhere the Corp could install `cardCode` right now and pay the install cost without trashing anything: each server it may go in, then a new remote. */
export function affordableCorpDestinations(state: GameState, cardCode: CardCode): InstallDestination[] {
  const destinations: InstallDestination[] = [...(Object.keys(state.corp.servers) as ServerId[]).map((serverId) => ({ serverId })), { newRemote: true }];
  return destinations.filter((d) => !corpDestinationViolation(state, cardCode, d) && installCost(state, cardCode, d) <= state.corp.credits);
}

/**
 * Puts a Corp card into `destination`, unrezzed, creating the new remote if
 * that's where it goes. This is the part of installing shared by the
 * install action and card effects (Ansel 1.0, Brân 1.0); they pay, or
 * ignore, the costs themselves. Ice goes outermost (CR §8.5.2d) unless
 * `iceIndex` puts it elsewhere (0 = innermost).
 */
export function placeCorpCard(
  state: GameState,
  cardId: InstanceId,
  destination: InstallDestination,
  iceIndex?: number
): { state: GameState; events: GameEvent[] } {
  let next = state;
  let serverId: ServerId;
  if ("newRemote" in destination) {
    const created = createRemoteServer(next);
    next = created.state;
    serverId = created.remoteId;
  } else {
    serverId = destination.serverId;
  }
  if (getCard(next.cards[cardId]!.code).typeCode === "ice") {
    // moveCard() appends, and the end of `ice` is the outermost position
    // under the innermost-first convention (spec §5.1).
    next = moveCard(next, cardId, { kind: "server-ice", serverId });
    if (iceIndex !== undefined) next = moveIceTo(next, serverId, cardId, iceIndex);
  } else {
    next = moveCard(next, cardId, { kind: "server-root", serverId });
  }
  next = updateCard(next, cardId, (c) => ({ ...c, flags: { ...c.flags, installedThisTurn: true } }));
  return { state: next, events: [{ kind: "installed", side: "corp", cardId, serverId }] };
}

/**
 * Moves `iceId`, already protecting `serverId`, to `index`. A run on that
 * server at or outside `index` has its position moved out by one too, so
 * it stays at the same ice (Brân 1.0 installing inward of itself mid-run).
 */
function moveIceTo(state: GameState, serverId: ServerId, iceId: InstanceId, index: number): GameState {
  const ice = state.corp.servers[serverId]!.ice.filter((id) => id !== iceId);
  ice.splice(index, 0, iceId);
  const next = withServer(state, serverId, (s) => ({ ...s, ice }));
  const run = next.run;
  if (!run || run.attackedServer !== serverId || index > run.approachIndex) return next;
  return { ...next, run: { ...run, approachIndex: run.approachIndex + 1 } };
}
