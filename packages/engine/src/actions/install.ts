import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import { resolveEffect } from "../effects/resolve.js";
import type { GameState } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import { moveCard, createRemoteServer } from "../state/zones.js";
import { canAfford, payClickCredit } from "./costs.js";
import { breaksConsoleLimit, hasMemoryFor, installCost, payRunnerInstallCredits } from "./installRules.js";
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

// NOT YET IMPLEMENTED: CR §8.5.6 lets the Corp optionally trash cards
// already in a root before installing over them. Without it, installing a
// second agenda or asset into a remote that already holds one is refused
// outright (see canInstallCorp) rather than offering to trash the old card.

/** The agenda or asset already in `serverId`'s root, if any — a remote holds at most one (CR §8.5.2b). */
function agendaOrAssetInRoot(state: GameState, serverId: ServerId): InstanceId | null {
  const root = state.corp.servers[serverId]?.root ?? [];
  return root.find((id) => ["agenda", "asset"].includes(getCard(state.cards[id]!.code).typeCode)) ?? null;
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
  if (!destination) return { message: "Corp install requires a destination server" };
  if ("serverId" in destination) {
    const server = state.corp.servers[destination.serverId];
    if (!server) return { message: "Unknown destination server" };
    if (def.typeCode === "agenda" || def.typeCode === "asset") {
      if (server.kind !== "remote") {
        return { message: "Agendas/assets install into the root of a remote server (CR §8.5.2b)" };
      }
      if (agendaOrAssetInRoot(state, destination.serverId)) {
        return { message: "That remote server already holds an agenda or asset" };
      }
    }
  }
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
    const def = getCard(card.code);
    let next = payClickCredit(state, "corp", {
      clicks: CLICK_INSTALL_COST.clicks,
      credits: installCost(state, card.code, action.destination),
    });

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
