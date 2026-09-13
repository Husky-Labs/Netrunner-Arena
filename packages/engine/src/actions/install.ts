import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import { resolveEffect } from "../effects/resolve.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { moveCard } from "../state/zones.js";
import { canAfford, payClickCredit } from "./costs.js";
import {
  breaksConsoleLimit,
  corpDestinationViolation,
  hasMemoryFor,
  installCost,
  payRunnerInstallCredits,
} from "./installRules.js";
import type { Action, GameEvent, InstallDestination, RuleViolation } from "./types.js";

export { installCost };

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

/**
 * Whether the Corp can install `cardId` from HQ into `destination` with the
 * install action. The cost it must afford is the one with nothing trashed:
 * trashing ice in the server can only lower it.
 */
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
  if (!destination) return { message: "Corp install requires a destination server" };
  const violation = corpDestinationViolation(state, card.code, destination);
  if (violation) return violation;
  if (!canAfford(state, "corp", { clicks: CLICK_INSTALL_COST.clicks, credits: installCost(state, card.code, destination) })) {
    return { message: "Cannot afford install cost" };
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
  if (!hasMemoryFor(state, card.code)) return { message: "Not enough memory units" };
  if (breaksConsoleLimit(state, card.code)) return { message: "Limit 1 console per player" };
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
    // The install cost is paid once the Corp is done trashing cards in the server (see `installTo`).
    const paid = payClickCredit(state, "corp", CLICK_INSTALL_COST);
    return resolveEffect(paid, { kind: "applyCardAction", cardId: action.cardId, action: { kind: "installTo", destination: action.destination! }, side: "corp" });
  }

  const violation = canInstallRunner(state, action.cardId, action.hostTarget);
  if (violation) return { state, events: [], error: violation };
  const def = getCard(card.code);
  let next = payClickCredit(state, "runner", CLICK_INSTALL_COST);
  next = payRunnerInstallCredits(next, card.code);

  // moveCard() takes care of the memory the program uses.
  const zoneKind = def.typeCode === "program" ? "rig-program" : def.typeCode === "hardware" ? "rig-hardware" : "rig-resource";
  next = moveCard(next, action.cardId, { kind: zoneKind });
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
