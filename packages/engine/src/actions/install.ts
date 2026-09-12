import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import { evaluateCondition, resolveEffect } from "../effects/resolve.js";
import type { GameState } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import { moveCard, createRemoteServer } from "../state/zones.js";
import { canAfford, payClickCredit } from "./costs.js";
import type { Action, GameEvent, InstallDestination, RuleViolation } from "./types.js";

function applyOnInstall(
  state: GameState,
  cardId: InstanceId,
  code: Parameters<typeof getCard>[0]
): { state: GameState; events: GameEvent[] } {
  const onInstall = getCardScript(code)?.onInstall;
  if (!onInstall) return { state, events: [] };
  return resolveEffect(state, onInstall, { selfId: cardId });
}

const CLICK_INSTALL_COST = { clicks: 1, credits: 0 };

// NOT YET IMPLEMENTED: CR §8.5.6 lets the Corp optionally trash other cards
// already in a root before installing over them. No card scripts exist until
// M5, and nothing in the base install shell depends on it yet — add it as
// part of scripting the first card whose interaction needs it (e.g. Spin
// Doctor), rather than speculatively now.

const RUNNER_INSTALLABLE_TYPES = ["program", "hardware", "resource"] as const;

/** The first active Runner card (rig or identity) offering an unused `providesInstallDiscount` applicable to `typeCode`, if any. */
function findRunnerInstallDiscountProvider(state: GameState, typeCode: string): InstanceId | null {
  const candidates = [state.runner.identity, ...state.runner.rig.programs, ...state.runner.rig.hardware, ...state.runner.rig.resources];
  for (const id of candidates) {
    const card = state.cards[id];
    if (!card) continue;
    const provided = getCardScript(card.code)?.providesInstallDiscount;
    if (!provided) continue;
    if (provided.cardTypes && !provided.cardTypes.includes(typeCode as (typeof RUNNER_INSTALLABLE_TYPES)[number])) continue;
    if (card.flags.usedInstallDiscountThisTurn) continue;
    return id;
  }
  return null;
}

export function installCost(state: GameState, cardCode: Parameters<typeof getCard>[0]): number {
  const def = getCard(cardCode);
  if (def.typeCode === "agenda") return 0;
  if (def.typeCode === "identity") throw new Error("Identities are never installed");
  const base = def.cost ?? 0;
  const discount = getCardScript(cardCode)?.installCostDiscount;
  let cost = discount && evaluateCondition(state, discount.condition) ? Math.max(0, base - discount.amount) : base;

  if ((RUNNER_INSTALLABLE_TYPES as readonly string[]).includes(def.typeCode)) {
    const providerId = findRunnerInstallDiscountProvider(state, def.typeCode);
    if (providerId) {
      const provided = getCardScript(state.cards[providerId]!.code)!.providesInstallDiscount!;
      cost = Math.max(0, cost - provided.amount);
    }
  }
  return cost;
}

export function canInstallCorp(
  state: GameState,
  cardId: InstanceId,
  destination: InstallDestination | undefined
): RuleViolation | null {
  const card = state.cards[cardId];
  if (!card) return { message: "Unknown card" };
  if (card.zone.kind !== "hq") return { message: "Corp can only install from HQ" };
  const def = getCard(card.code);
  if (!["agenda", "asset", "upgrade", "ice"].includes(def.typeCode)) {
    return { message: `Cannot install a ${def.typeCode} with the install action` };
  }
  if (!canAfford(state, "corp", { clicks: CLICK_INSTALL_COST.clicks, credits: installCost(state, card.code) })) {
    return { message: "Cannot afford install cost" };
  }
  if (!destination) return { message: "Corp install requires a destination server" };
  if ("serverId" in destination) {
    if (def.typeCode === "agenda" || def.typeCode === "asset") {
      const server = state.corp.servers[destination.serverId];
      if (!server || server.kind !== "remote") {
        return { message: "Agendas/assets install into the root of a remote server (CR §8.5.2b)" };
      }
    }
    if (!state.corp.servers[destination.serverId]) return { message: "Unknown destination server" };
  }
  return null;
}

function allInstalledIce(state: GameState): InstanceId[] {
  return Object.values(state.corp.servers).flatMap((s) => s.ice);
}

export function canInstallRunner(state: GameState, cardId: InstanceId, hostTarget?: InstanceId): RuleViolation | null {
  const card = state.cards[cardId];
  if (!card) return { message: "Unknown card" };
  if (card.zone.kind !== "grip") return { message: "Runner can only install from the grip" };
  const def = getCard(card.code);
  if (!["program", "hardware", "resource"].includes(def.typeCode)) {
    return { message: `Cannot install a ${def.typeCode} with the install action` };
  }
  if (!canAfford(state, "runner", { clicks: CLICK_INSTALL_COST.clicks, credits: installCost(state, card.code) })) {
    return { message: "Cannot afford install cost" };
  }
  if (def.typeCode === "program") {
    const memoryCost = def.memoryCost ?? 0;
    const available = state.runner.memoryUnits.available - state.runner.memoryUnits.used;
    if (memoryCost > available) return { message: "Not enough memory units" };
  }
  if (def.subtypes.includes("Trojan")) {
    if (!hostTarget) return { message: "This program must be installed hosted on a piece of ice" };
    if (!allInstalledIce(state).includes(hostTarget)) return { message: "Host target must be an installed piece of ice" };
  }
  return null;
}

export function applyClickInstall(
  state: GameState,
  action: Extract<Action, { type: "click-install" }>
): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const card = state.cards[action.cardId];
  if (!card) return { state, events: [], error: { message: "Unknown card" } };
  const side = state.turn.activePlayer;

  if (side === "corp") {
    const violation = canInstallCorp(state, action.cardId, action.destination);
    if (violation) return { state, events: [], error: violation };
    const def = getCard(card.code);
    let next = payClickCredit(state, "corp", { clicks: CLICK_INSTALL_COST.clicks, credits: installCost(state, card.code) });

    let serverId: ServerId;
    if (action.destination && "newRemote" in action.destination) {
      const created = createRemoteServer(next);
      next = created.state;
      serverId = created.remoteId;
    } else {
      serverId = (action.destination as { serverId: ServerId }).serverId;
    }

    if (def.typeCode === "ice") {
      // Ice always installs to the OUTERMOST position (CR §8.5.2d), which is
      // the end of the `ice` array under the innermost-first convention
      // (spec §5.1) — moveCard() appends there by default.
      next = moveCard(next, action.cardId, { kind: "server-ice", serverId });
    } else {
      next = moveCard(next, action.cardId, { kind: "server-root", serverId });
    }
    next = { ...next, cards: { ...next.cards, [action.cardId]: { ...next.cards[action.cardId]!, flags: { ...next.cards[action.cardId]!.flags, installedThisTurn: true } } } };
    const events: GameEvent[] = [{ kind: "installed", side: "corp", cardId: action.cardId, serverId }];
    const onInstall = applyOnInstall(next, action.cardId, card.code);
    next = onInstall.state;
    events.push(...onInstall.events);
    return { state: next, events };
  }

  const violation = canInstallRunner(state, action.cardId, action.hostTarget);
  if (violation) return { state, events: [], error: violation };
  const def = getCard(card.code);
  const discountProviderId = findRunnerInstallDiscountProvider(state, def.typeCode);
  let next = payClickCredit(state, "runner", { clicks: CLICK_INSTALL_COST.clicks, credits: installCost(state, card.code) });
  if (discountProviderId) {
    next = {
      ...next,
      cards: { ...next.cards, [discountProviderId]: { ...next.cards[discountProviderId]!, flags: { ...next.cards[discountProviderId]!.flags, usedInstallDiscountThisTurn: true } } },
    };
  }

  const zoneKind = def.typeCode === "program" ? "rig-program" : def.typeCode === "hardware" ? "rig-hardware" : "rig-resource";
  next = moveCard(next, action.cardId, { kind: zoneKind });
  if (def.typeCode === "program") {
    const memoryCost = def.memoryCost ?? 0;
    next = {
      ...next,
      runner: { ...next.runner, memoryUnits: { ...next.runner.memoryUnits, used: next.runner.memoryUnits.used + memoryCost } },
    };
  }
  if (def.subtypes.includes("Trojan") && action.hostTarget) {
    const hostId = action.hostTarget;
    next = {
      ...next,
      cards: {
        ...next.cards,
        [action.cardId]: { ...next.cards[action.cardId]!, hostedOn: hostId },
        [hostId]: { ...next.cards[hostId]!, hosted: [...next.cards[hostId]!.hosted, action.cardId] },
      },
    };
  }
  const events: GameEvent[] = [{ kind: "installed", side: "runner", cardId: action.cardId }];
  const onInstall = applyOnInstall(next, action.cardId, card.code);
  next = onInstall.state;
  events.push(...onInstall.events);
  return { state: next, events };
}
