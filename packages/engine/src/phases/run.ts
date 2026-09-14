import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import type { GameEvent } from "../actions/types.js";
import { canRez } from "../actions/rezScore.js";
import { startBreach } from "./breach.js";
import { endRun, evaluateCondition, resolveEffect } from "../effects/resolve.js";
import type { GameState } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import type { RunState } from "../state/run.js";
import { getServer } from "../state/zones.js";

export { endRun };

/**
 * One step of a run. `advance()` stops after any step with events, so
 * triggers on them resolve before the run moves on (the Runner approaching a
 * server has to be answered before the breach).
 */
export interface RunStep {
  state: GameState;
  events: GameEvent[];
}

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
    runCredits: 0,
    breach: null,
    onSuccessEffect: null,
    onSuccessSelfId: null,
    stoleAgendaDuringRun: false,
    accessCount: 0,
    cannotStealOrTrashThisRun: false,
    subroutineResumeIndex: null,
    persistentTriggers: [],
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

/** Whether the Corp could rez something in the attacked server's root right now. */
function corpCanRezInAttackedServer(state: GameState): boolean {
  const run = state.run;
  if (!run) return false;
  return (state.corp.servers[run.attackedServer]?.root ?? []).some((id) => canRez(state, id) === null);
}

/** The Runner approaches the attacked server. "Whenever the Runner approaches this server" triggers get to resolve before the run succeeds. */
function approachServer(state: GameState): RunStep {
  const run = state.run!;
  return {
    state: { ...state, run: { ...run, phase: "success" } },
    events: [{ kind: "approached-server", serverId: run.attackedServer }],
  };
}

/**
 * Resolves the unbroken subroutines on `iceId` from `fromIndex`, in printed
 * order. Stops when one ends the run or the game, or asks a player
 * something (spec §6.6: prompts are state, not callbacks) — in that case
 * `subroutineResumeIndex` records where to pick up once it's answered
 * (`resumeSubroutines`), so a choice partway down the ice (Karunā's "the
 * Runner may jack out", Ansel 1.0's "trash 1 installed Runner card")
 * doesn't skip the subroutines after it.
 */
function resolveUnbrokenSubroutines(state: GameState, iceId: InstanceId, fromIndex = 0): { state: GameState; events: GameEvent[] } {
  const card = state.cards[iceId];
  if (!card) return { state, events: [] };
  const script = getCardScript(card.code);
  const subroutines = script?.subroutines ?? [];
  const broken = new Set(state.run?.brokenSubroutines[iceId] ?? []);
  let current = state;
  const events: GameEvent[] = [];
  for (let i = fromIndex; i < subroutines.length; i++) {
    if (broken.has(i)) continue;
    events.push({ kind: "subroutine-resolved", iceId, index: i });
    const result = resolveEffect(current, subroutines[i]!.effect, { selfId: iceId, midSubroutineResolution: true });
    current = result.state;
    events.push(...result.events);
    if (current.winner !== null || current.run === null || current.run.phase === "run-ends") return { state: current, events };
    if (current.pendingPrompt !== null) {
      return { state: { ...current, run: { ...current.run, subroutineResumeIndex: i + 1 } }, events };
    }
  }
  return { state: current, events };
}

/** Resolves subroutines from `fromIndex` and, if the run survives with nothing left to answer, moves on to Movement. */
function finishEncounter(state: GameState, iceId: InstanceId, fromIndex: number): { state: GameState; events: GameEvent[] } {
  const resolved = resolveUnbrokenSubroutines(state, iceId, fromIndex);
  const after = resolved.state;
  if (after.winner !== null || !after.run || after.run.phase !== "encounter-ice" || after.pendingPrompt !== null) return resolved;
  return { state: { ...after, run: { ...after.run, phase: "movement", strengthBoosts: {} } }, events: resolved.events };
}

/** Picks subroutine resolution back up after a prompt raised by one of them has been answered. */
export function resumeSubroutines(state: GameState): { state: GameState; events: GameEvent[] } {
  const run = state.run;
  if (!run || run.phase !== "encounter-ice" || state.pendingPrompt !== null) return { state, events: [] };
  const iceId = currentIce(state);
  const fromIndex = run.subroutineResumeIndex;
  const cleared: GameState = { ...state, run: { ...run, subroutineResumeIndex: null } };
  if (!iceId || fromIndex === null) {
    return { state: { ...cleared, run: { ...cleared.run!, phase: "movement", strengthBoosts: {} } }, events: [] };
  }
  return finishEncounter(cleared, iceId, fromIndex);
}

/**
 * One step of the run machine (mirrors `runPhaseStep` in phases/turn.ts).
 * Returns null when the current phase requires a player decision — the
 * corresponding action handler (rez/no-rez, break/pump/continue-encounter,
 * jack-out/continue-movement) performs the actual transition before the
 * caller loops back in.
 */
export function runRunPhaseStep(state: GameState): RunStep | null {
  const run = state.run;
  if (!run) return null;

  switch (run.phase) {
    case "initiation": {
      const phase = run.approachIndex >= 0 ? "approach-ice" : "movement";
      return { state: { ...state, run: { ...run, phase } }, events: [] };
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
    case "approach-server":
      // The Corp decides (rez, or no-rez to let the Runner in) only when it
      // has something in the server's root it could rez; otherwise the
      // Runner approaches straight away.
      if (corpCanRezInAttackedServer(state)) return null;
      return approachServer(state);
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
        // The run stays in Success even once the breach is done: triggers on
        // the breach's events (a steal) resolve while the run is still going,
        // before the next step ends it. Ending it here would cut those short
        // (a `sequence` stops at `run-ends`, e.g. Pantograph's install).
        const started = startBreach(current, run.attackedServer);
        return { state: started.state, events: [...events, ...started.events] };
      }
      // Re-entered once the breach's triggers and prompts have resolved. If
      // the breach is still going (another candidate needs a decision),
      // advance() will have already stopped on that pendingPrompt before
      // calling this again — so getting here at all means the breach is done.
      return { state: { ...state, run: { ...run, phase: "run-ends" } }, events: [] };
    }
    case "run-ends": {
      const next: GameState = {
        ...state,
        // Any credits left on the run (Overclock's) go with it.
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
            persistentTriggers: run.persistentTriggers,
          },
        ],
      };
    }
  }
}

/** Declines to rez: the approached ice isn't encountered, or (while the Runner approaches the server) the Runner goes in. */
export function applyNoRez(state: GameState): RunStep {
  if (state.run?.phase === "approach-server") return approachServer(state);
  if (!state.run || state.run.phase !== "approach-ice") return { state, events: [] };
  // CR §11.4: an unrezzed (or declined) approached ice is never encountered — go straight to Movement.
  const iceId = currentIce(state);
  return { state: { ...state, run: { ...state.run, phase: "movement" } }, events: [{ kind: "declined-rez", ...(iceId ? { iceId } : {}) }] };
}

export function applyContinueEncounter(state: GameState): { state: GameState; events: GameEvent[] } {
  const run = state.run;
  if (!run || run.phase !== "encounter-ice") return { state, events: [] };
  const iceId = currentIce(state);
  if (!iceId) return { state, events: [] };
  return finishEncounter(state, iceId, 0);
}

export function applyJackOut(state: GameState): { state: GameState; events: GameEvent[] } {
  if (!state.run || state.run.phase !== "movement") return { state, events: [] };
  // CR §6.6/§11.4: jack out is only available in Movement, and ends the run unsuccessfully.
  const ended = endRun(state, false);
  return { state: ended.state, events: [{ kind: "jacked-out" }, ...ended.events] };
}

export function applyContinueMovement(state: GameState): { state: GameState; events: GameEvent[] } {
  const run = state.run;
  if (!run || run.phase !== "movement") return { state, events: [] };
  const newIndex = run.approachIndex - 1;
  if (newIndex >= 0) {
    const passedId = currentIce(state);
    return {
      state: { ...state, run: { ...run, phase: "approach-ice", approachIndex: newIndex } },
      events: [{ kind: "passed-ice", ...(passedId ? { iceId: passedId } : {}) }],
    };
  }
  return { state: { ...state, run: { ...run, phase: "approach-server", approachIndex: newIndex } }, events: [] };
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
