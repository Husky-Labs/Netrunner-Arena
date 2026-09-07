import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import type { GameEvent } from "../actions/types.js";
import { startBreach } from "./breach.js";
import { endRun, evaluateCondition, resolveEffect } from "../effects/resolve.js";
import type { GameState } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import type { RunState } from "../state/run.js";
import { getServer } from "../state/zones.js";

export { endRun };

/** CR §11.4 Initiation: announce the server, fill the bad publicity fund, set position to the outermost ice. */
export function startRun(state: GameState, serverId: ServerId): { state: GameState; events: GameEvent[] } {
  const server = getServer(state, serverId);
  const run: RunState = {
    attackedServer: serverId,
    phase: "initiation",
    approachIndex: server.ice.length - 1,
    successful: false,
    brokenSubroutines: {},
    strengthBoosts: {},
    accessCountModifier: 0,
    rezCostModifier: 0,
    badPublicityFund: state.corp.badPublicity,
    breach: null,
    onSuccessEffect: null,
    onSuccessSelfId: null,
    stoleAgendaDuringRun: false,
    accessCount: 0,
    cannotStealOrTrashThisRun: false,
  };
  const next: GameState = { ...state, run, runner: { ...state.runner, ranServersThisTurn: [...state.runner.ranServersThisTurn, serverId] } };
  return { state: next, events: [{ kind: "run-initiated", serverId }] };
}

function currentIce(state: GameState): InstanceId | null {
  const run = state.run;
  if (!run || run.approachIndex < 0) return null;
  const server = getServer(state, run.attackedServer);
  return server.ice[run.approachIndex] ?? null;
}

/**
 * Resolves every unbroken subroutine on `iceId`, in printed order, stopping
 * immediately if one ends the run OR sets a pendingPrompt (a genuine choice,
 * e.g. Ballista's "trash 1 installed program or end the run" — spec §6.6:
 * prompts are state, not callbacks, so this call simply returns with the
 * prompt pending; `applyResolvePrompt`'s "effect-choice" branch handles
 * transitioning the run onward once it's answered). Assumes such a choice
 * is the last subroutine that needs resolving on this ice this encounter —
 * see the note in promptResolve.ts.
 */
function resolveUnbrokenSubroutines(state: GameState, iceId: InstanceId): { state: GameState; events: GameEvent[] } {
  const card = state.cards[iceId];
  if (!card) return { state, events: [] };
  const script = getCardScript(card.code);
  const subroutines = script?.subroutines ?? [];
  const broken = new Set(state.run?.brokenSubroutines[iceId] ?? []);
  let current = state;
  const events: GameEvent[] = [];
  for (let i = 0; i < subroutines.length; i++) {
    if (broken.has(i)) continue;
    events.push({ kind: "subroutine-resolved", iceId, index: i });
    const result = resolveEffect(current, subroutines[i]!.effect, { selfId: iceId, midSubroutineResolution: true });
    current = result.state;
    events.push(...result.events);
    if (current.run?.phase === "run-ends" || current.pendingPrompt !== null) return { state: current, events };
  }
  return { state: current, events };
}

/**
 * One step of the run machine (mirrors `runPhaseStep` in phases/turn.ts).
 * Returns null when the current phase requires a player decision — the
 * corresponding action handler (rez/no-rez, break/pump/continue-encounter,
 * jack-out/continue-movement) performs the actual transition before the
 * caller loops back in.
 */
export function runRunPhaseStep(state: GameState): { state: GameState; events: GameEvent[] } | null {
  const run = state.run;
  if (!run) return null;

  switch (run.phase) {
    case "initiation": {
      const phase = run.approachIndex >= 0 ? "approach-ice" : "movement";
      return { state: { ...state, run: { ...run, phase } }, events: [{ kind: "run-approached-server", serverId: run.attackedServer }] };
    }
    case "approach-ice": {
      const iceId = currentIce(state);
      if (!iceId) return { state: { ...state, run: { ...run, phase: "movement" } }, events: [] };
      const card = state.cards[iceId]!;
      if (card.rezzed) {
        return { state: { ...state, run: { ...run, phase: "encounter-ice" } }, events: [{ kind: "approached", iceId }] };
      }
      return null; // Corp's rez/no-rez decision.
    }
    case "encounter-ice":
      return null; // Runner's break/pump/continue-encounter decision.
    case "movement":
      return null; // Runner's jack-out/continue-movement decision.
    case "success": {
      if (!run.successful) {
        // First entry: mark successful, resolve any one-shot "if
        // successful" effect (CR §11.4 Success — these resolve BEFORE the
        // breach itself), then kick off the breach.
        let current: GameState = { ...state, run: { ...run, successful: true } };
        const events: GameEvent[] = [];
        if (run.onSuccessEffect) {
          const context = run.onSuccessSelfId ? { selfId: run.onSuccessSelfId } : {};
          const result = resolveEffect(current, run.onSuccessEffect, context);
          current = result.state;
          events.push(...result.events);
          if (current.run) current = { ...current, run: { ...current.run, onSuccessEffect: null, onSuccessSelfId: null } };
          if (current.pendingPrompt !== null || current.winner !== null || current.run?.phase === "run-ends") {
            return { state: current, events };
          }
        }
        const started = startBreach(current, run.attackedServer);
        if (started.state.pendingPrompt) return { state: started.state, events: [...events, ...started.events] };
        return {
          state: { ...started.state, run: started.state.run ? { ...started.state.run, phase: "run-ends" } : null },
          events: [...events, ...started.events],
        };
      }
      // Re-entered after a mid-breach prompt resolved. If the breach is still
      // going (another candidate needs a decision), advance() will have
      // already stopped on that pendingPrompt before calling this again —
      // so getting here at all means the breach is done.
      return { state: { ...state, run: { ...run, phase: "run-ends" } }, events: [] };
    }
    case "run-ends": {
      const next: GameState = {
        ...state,
        run: null,
        runner: run.successful ? { ...state.runner, madeSuccessfulRunThisTurn: true } : state.runner,
      };
      return {
        state: next,
        events: [
          {
            kind: "run-complete",
            successful: run.successful,
            serverId: run.attackedServer,
            stoleAgenda: run.stoleAgendaDuringRun,
            accessCount: run.accessCount,
          },
        ],
      };
    }
  }
}

export function applyNoRez(state: GameState): { state: GameState; events: GameEvent[] } {
  if (!state.run || state.run.phase !== "approach-ice") return { state, events: [] };
  // CR §11.4: an unrezzed (or declined) approached ice is never encountered — go straight to Movement.
  return { state: { ...state, run: { ...state.run, phase: "movement" } }, events: [{ kind: "declined-rez" }] };
}

export function applyContinueEncounter(state: GameState): { state: GameState; events: GameEvent[] } {
  const run = state.run;
  if (!run || run.phase !== "encounter-ice") return { state, events: [] };
  const iceId = currentIce(state);
  if (!iceId) return { state, events: [] };
  const resolved = resolveUnbrokenSubroutines(state, iceId);
  if (resolved.state.run?.phase === "run-ends" || resolved.state.pendingPrompt !== null) return resolved;
  const next: GameState = { ...resolved.state, run: { ...resolved.state.run!, phase: "movement", strengthBoosts: {} } };
  return { state: next, events: resolved.events };
}

export function applyJackOut(state: GameState): { state: GameState; events: GameEvent[] } {
  if (!state.run || state.run.phase !== "movement") return { state, events: [] };
  // CR §6.6/§11.4: jack out is only available in Movement, and ends the run unsuccessfully.
  return endRun(state, false);
}

export function applyContinueMovement(state: GameState): { state: GameState; events: GameEvent[] } {
  const run = state.run;
  if (!run || run.phase !== "movement") return { state, events: [] };
  const newIndex = run.approachIndex - 1;
  if (newIndex >= 0) {
    return {
      state: { ...state, run: { ...run, phase: "approach-ice", approachIndex: newIndex } },
      events: [{ kind: "passed-ice" }],
    };
  }
  return { state: { ...state, run: { ...run, phase: "success", approachIndex: newIndex } }, events: [{ kind: "approached-server" }] };
}

export function currentEncounterIce(state: GameState): InstanceId | null {
  return currentIce(state);
}

export function effectiveStrength(state: GameState, iceId: InstanceId): number {
  const def = getCard(state.cards[iceId]!.code);
  const base = "strength" in def ? (def.strength ?? 0) : 0;
  // Per-encounter modifiers targeting the ice itself (e.g. Leech's hosted
  // virus counter: "-1 strength for the remainder of this encounter")
  // share the same strengthBoosts map as breaker pumps, keyed by instance id.
  const boost = state.run?.strengthBoosts[iceId] ?? 0;
  // A card-scripted static condition (e.g. Palisade/Pharos) — always live,
  // not tied to the current encounter.
  const script = getCardScript(state.cards[iceId]!.code)?.strengthModifier;
  const staticBonus = script && evaluateCondition(state, script.condition, { selfId: iceId }) ? script.amount : 0;
  return base + boost + staticBonus;
}

/** Currently-installed Runner programs with the Icebreaker subtype — e.g. Echelon/Unity's "+X per installed icebreaker (including this one)". */
export function countInstalledIcebreakers(state: GameState): number {
  return state.runner.rig.programs.filter((id) => getCard(state.cards[id]!.code).subtypes.includes("Icebreaker")).length;
}

export function effectiveBreakerStrength(state: GameState, breakerId: InstanceId): number {
  const def = getCard(state.cards[breakerId]!.code);
  const base = "strength" in def ? (def.strength ?? 0) : 0;
  const boost = state.run?.strengthBoosts[breakerId] ?? 0;
  const perIcebreaker = getCardScript(state.cards[breakerId]!.code)?.breakerStrengthPerInstalledIcebreaker ?? 0;
  return base + boost + perIcebreaker * countInstalledIcebreakers(state);
}
