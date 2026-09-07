import type { GameState } from "./game.js";
import type { InstanceId } from "./ids.js";

/**
 * Every "ownership" zone array in the state, flattened to (id, zoneArrayName)
 * pairs. Used by property tests to assert every InstanceId lives in exactly
 * one zone array and none is duplicated (spec §12.4). `hostedOn`/`hosted`
 * links are relationships, not zone membership — a hosted card still belongs
 * to exactly one zone array (typically its owner's rig) in addition to being
 * referenced by its host's `hosted` list.
 */
export function collectZoneMembership(state: GameState): Map<InstanceId, string[]> {
  const membership = new Map<InstanceId, string[]>();
  const record = (id: InstanceId, zoneArrayName: string): void => {
    const existing = membership.get(id);
    if (existing) existing.push(zoneArrayName);
    else membership.set(id, [zoneArrayName]);
  };

  record(state.corp.identity, "corp.identity");
  for (const id of state.corp.hq) record(id, "corp.hq");
  for (const id of state.corp.rd) record(id, "corp.rd");
  for (const id of state.corp.archivesFaceUp) record(id, "corp.archivesFaceUp");
  for (const id of state.corp.archivesFaceDown) record(id, "corp.archivesFaceDown");
  for (const id of state.corp.scoreArea) record(id, "corp.scoreArea");
  for (const [serverId, server] of Object.entries(state.corp.servers)) {
    for (const id of server.ice) record(id, `corp.servers.${serverId}.ice`);
    for (const id of server.root) record(id, `corp.servers.${serverId}.root`);
  }
  for (const id of state.corp.setAside) record(id, "corp.setAside");

  record(state.runner.identity, "runner.identity");
  for (const id of state.runner.stack) record(id, "runner.stack");
  for (const id of state.runner.grip) record(id, "runner.grip");
  for (const id of state.runner.heap) record(id, "runner.heap");
  for (const id of state.runner.scoreArea) record(id, "runner.scoreArea");
  for (const id of state.runner.rig.programs) record(id, "runner.rig.programs");
  for (const id of state.runner.rig.hardware) record(id, "runner.rig.hardware");
  for (const id of state.runner.rig.resources) record(id, "runner.rig.resources");
  for (const id of state.runner.setAside) record(id, "runner.setAside");

  return membership;
}

export interface ZoneInvariantViolation {
  id: InstanceId;
  zones: string[];
}

/** Returns every InstanceId that is in zero or more-than-one zone array, or that is missing from `state.cards`. */
export function findZoneInvariantViolations(state: GameState): ZoneInvariantViolation[] {
  const membership = collectZoneMembership(state);
  const violations: ZoneInvariantViolation[] = [];

  for (const [id, zones] of membership) {
    if (zones.length !== 1) violations.push({ id, zones });
  }
  const allCardIds = new Set(Object.keys(state.cards) as InstanceId[]);
  for (const id of allCardIds) {
    if (!membership.has(id)) violations.push({ id, zones: [] });
  }
  for (const id of membership.keys()) {
    if (!allCardIds.has(id)) violations.push({ id, zones: ["<missing from state.cards>"] });
  }
  return violations;
}
