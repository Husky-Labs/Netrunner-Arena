import { getCard } from "@netrunner/data";
import { emptyCounters, ownerOfZone, type CardInstance, type TurnFlags, type ZoneRef } from "./card.js";
import type { GameState } from "./game.js";
import type { InstanceId } from "./ids.js";
import { newCentralServer, newRemoteServer, type Server } from "./server.js";
import type { RemoteId, ServerId } from "./ids.js";

export function getZoneIds(state: GameState, zone: ZoneRef): readonly InstanceId[] {
  switch (zone.kind) {
    case "hq":
      return state.corp.hq;
    case "rd":
      return state.corp.rd;
    case "archives":
      return zone.faceup ? state.corp.archivesFaceUp : state.corp.archivesFaceDown;
    case "corp-score":
      return state.corp.scoreArea;
    case "server-ice":
      return getServer(state, zone.serverId).ice;
    case "server-root":
      return getServer(state, zone.serverId).root;
    case "stack":
      return state.runner.stack;
    case "grip":
      return state.runner.grip;
    case "heap":
      return state.runner.heap;
    case "runner-score":
      return state.runner.scoreArea;
    case "rig-program":
      return state.runner.rig.programs;
    case "rig-hardware":
      return state.runner.rig.hardware;
    case "rig-resource":
      return state.runner.rig.resources;
    case "set-aside":
      return zone.side === "corp" ? state.corp.setAside : state.runner.setAside;
    case "identity":
      return [zone.side === "corp" ? state.corp.identity : state.runner.identity];
  }
}

export function getServer(state: GameState, serverId: ServerId): Server {
  const server = state.corp.servers[serverId];
  if (!server) throw new Error(`Unknown server: ${serverId}`);
  return server;
}

/** Immutably replaces the id list for `zone`. Not valid for "identity" zones (identities never move). */
export function withZoneIds(state: GameState, zone: ZoneRef, ids: InstanceId[]): GameState {
  switch (zone.kind) {
    case "hq":
      return { ...state, corp: { ...state.corp, hq: ids } };
    case "rd":
      return { ...state, corp: { ...state.corp, rd: ids } };
    case "archives":
      return zone.faceup ? { ...state, corp: { ...state.corp, archivesFaceUp: ids } } : { ...state, corp: { ...state.corp, archivesFaceDown: ids } };
    case "corp-score":
      return { ...state, corp: { ...state.corp, scoreArea: ids } };
    case "server-ice":
      return withServer(state, zone.serverId, (s) => ({ ...s, ice: ids }));
    case "server-root":
      return withServer(state, zone.serverId, (s) => ({ ...s, root: ids }));
    case "stack":
      return { ...state, runner: { ...state.runner, stack: ids } };
    case "grip":
      return { ...state, runner: { ...state.runner, grip: ids } };
    case "heap":
      return { ...state, runner: { ...state.runner, heap: ids } };
    case "runner-score":
      return { ...state, runner: { ...state.runner, scoreArea: ids } };
    case "rig-program":
      return { ...state, runner: { ...state.runner, rig: { ...state.runner.rig, programs: ids } } };
    case "rig-hardware":
      return { ...state, runner: { ...state.runner, rig: { ...state.runner.rig, hardware: ids } } };
    case "rig-resource":
      return { ...state, runner: { ...state.runner, rig: { ...state.runner.rig, resources: ids } } };
    case "set-aside":
      return zone.side === "corp" ? { ...state, corp: { ...state.corp, setAside: ids } } : { ...state, runner: { ...state.runner, setAside: ids } };
    case "identity":
      throw new Error("Identities never change zones");
  }
}

export function withServer(state: GameState, serverId: ServerId, update: (s: Server) => Server): GameState {
  const server = getServer(state, serverId);
  return {
    ...state,
    corp: { ...state.corp, servers: { ...state.corp.servers, [serverId]: update(server) } },
  };
}

/**
 * Creates a new remote server and returns its id alongside the updated
 * state. It takes the lowest number no existing remote uses, so a destroyed
 * remote's number is reused rather than the only remote on the table being
 * "Remote 2".
 */
export function createRemoteServer(state: GameState): { state: GameState; remoteId: RemoteId } {
  let n = 0;
  while (state.corp.servers[`remote-${n}` as RemoteId]) n++;
  const remoteId: RemoteId = `remote-${n}`;
  const nextState: GameState = {
    ...state,
    corp: {
      ...state.corp,
      nextRemoteSeq: Math.max(state.corp.nextRemoteSeq, n + 1),
      servers: { ...state.corp.servers, [remoteId]: newRemoteServer(remoteId) },
    },
  };
  return { state: nextState, remoteId };
}

/** Removes a remote server once it holds no ice and no root cards (spec §5.1). */
export function destroyEmptyRemoteIfNeeded(state: GameState, serverId: ServerId): GameState {
  if (!serverId.startsWith("remote-")) return state;
  const server = state.corp.servers[serverId];
  if (!server || server.ice.length > 0 || server.root.length > 0) return state;
  const rest = Object.fromEntries(Object.entries(state.corp.servers).filter(([id]) => id !== serverId)) as Record<ServerId, Server>;
  return { ...state, corp: { ...state.corp, servers: rest } };
}

const INSTALLED_ZONE_KINDS: ReadonlySet<ZoneRef["kind"]> = new Set(["server-ice", "server-root", "rig-program", "rig-hardware", "rig-resource"]);

/** Whether a card in `zone` is installed: in a server or in the Runner's rig. */
export function isInstalledZone(zone: ZoneRef): boolean {
  return INSTALLED_ZONE_KINDS.has(zone.kind);
}

/** Every installed piece of ice, server by server, each server's innermost first. */
export function installedIce(state: Pick<GameState, "corp">): InstanceId[] {
  return Object.values(state.corp.servers).flatMap((s) => s.ice);
}

/** The Runner's installed cards: programs, then hardware, then resources. */
export function rigCardIds(state: Pick<GameState, "runner">): InstanceId[] {
  const rig = state.runner.rig;
  return [...rig.programs, ...rig.hardware, ...rig.resources];
}

/**
 * Programs use memory while they're in the rig. Accounting for it here,
 * on every move in or out, frees a program's memory however it leaves
 * (trashed, a self-trashing ability, Mayfly) and charges it however it
 * arrives (the install action, Mutual Favor, Pantograph).
 */
function adjustMemoryUsed(state: GameState, card: CardInstance, oldZone: ZoneRef, newZone: ZoneRef): GameState {
  const entering = oldZone.kind !== "rig-program" && newZone.kind === "rig-program";
  const leaving = oldZone.kind === "rig-program" && newZone.kind !== "rig-program";
  if (!entering && !leaving) return state;
  const def = getCard(card.code);
  const memoryCost = def.typeCode === "program" ? (def.memoryCost ?? 0) : 0;
  if (memoryCost === 0) return state;
  const used = Math.max(0, state.runner.memoryUnits.used + (entering ? memoryCost : -memoryCost));
  return { ...state, runner: { ...state.runner, memoryUnits: { ...state.runner.memoryUnits, used } } };
}

/**
 * Moves a card instance to a new zone, removing it from its current zone
 * array and appending it to the new one (at the end — callers needing a
 * specific position, e.g. outermost ice, must reorder afterward).
 *
 * Hosting (spec §5.2) is handled bidirectionally: if `id` is hosted on
 * another card, moving `id` off the board unlinks it from its host's
 * `hosted` list; if `id` itself hosts other cards and is leaving an
 * installed zone, each hosted child is trashed too (e.g. "if the host ice
 * is uninstalled, this program is trashed" — Botulus, Tranquilizer).
 *
 * A card leaving the board also loses its counters, rezzed status and
 * flags, so nothing follows it to a discard pile or into a later install.
 * Effects that still need its counters read `EffectContext.lastKnownCounters`.
 */
export function moveCard(state: GameState, id: InstanceId, newZone: ZoneRef): GameState {
  const card = state.cards[id];
  if (!card) throw new Error(`Unknown card instance: ${id}`);
  const oldZone = card.zone;
  const leavingBoard = isInstalledZone(oldZone) && !isInstalledZone(newZone);
  let next = state;
  if (oldZone.kind !== "identity") {
    next = withZoneIds(
      next,
      oldZone,
      getZoneIds(next, oldZone).filter((existing) => existing !== id)
    );
  }
  // Idempotent: a card whose own effect already moved it to `newZone` (e.g. a
  // "trash 1 card from HQ" effect randomly picking the very card resolving
  // it, before the mechanical post-effect trash-move runs) shouldn't end up
  // duplicated in that zone's array.
  const targetIds = getZoneIds(next, newZone);
  next = withZoneIds(next, newZone, targetIds.includes(id) ? [...targetIds] : [...targetIds, id]);
  next = { ...next, cards: { ...next.cards, [id]: { ...next.cards[id]!, zone: newZone } } };

  if (card.hostedOn && leavingBoard) {
    const host = next.cards[card.hostedOn];
    if (host) {
      next = { ...next, cards: { ...next.cards, [card.hostedOn]: { ...host, hosted: host.hosted.filter((h) => h !== id) } } };
    }
  }
  if (card.hosted.length > 0 && leavingBoard) {
    for (const hostedId of card.hosted) {
      const hostedCard = next.cards[hostedId];
      if (!hostedCard) continue;
      const ownerHeap: ZoneRef = ownerOfZone(hostedCard.zone) === "corp" ? { kind: "archives", faceup: true } : { kind: "heap" };
      next = moveCard(next, hostedId, ownerHeap);
    }
  }
  if (leavingBoard) {
    const moved = next.cards[id]!;
    next = {
      ...next,
      cards: { ...next.cards, [id]: { ...moved, counters: emptyCounters(), rezzed: false, flags: {}, hostedOn: null, hosted: [] } },
    };
  }
  next = adjustMemoryUsed(next, card, oldZone, newZone);

  if (oldZone.kind === "server-ice" || oldZone.kind === "server-root") {
    next = destroyEmptyRemoteIfNeeded(next, oldZone.serverId);
  }
  return next;
}

export function updateCard(state: GameState, id: InstanceId, update: (card: CardInstance) => CardInstance): GameState {
  const card = state.cards[id];
  if (!card) throw new Error(`Unknown card instance: ${id}`);
  return { ...state, cards: { ...state.cards, [id]: update(card) } };
}

/** Sets some of a card's turn flags, keeping the rest. */
export function setTurnFlags(state: GameState, id: InstanceId, flags: TurnFlags): GameState {
  return updateCard(state, id, (card) => ({ ...card, flags: { ...card.flags, ...flags } }));
}

export { newCentralServer };
