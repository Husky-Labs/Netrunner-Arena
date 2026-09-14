import { drawForCorp, drawForRunner } from "./draw.js";
import { applyUseAbility, canUseAbility } from "./ability.js";
import { applyBreakSubroutines, applyPumpStrength, canBreakSubroutines, canPumpStrength } from "./breaker.js";
import { canAfford, gainCredits, payClickCredit } from "./costs.js";
import { applyClickInstall, canInstallCorp, canInstallRunner } from "./install.js";
import { applyAdvance, applyPurge, applyRemoveTag, applyTrashResource, canAdvance, canPurge, canRemoveTag, canTrashResource } from "./misc.js";
import { applyPlay, canPlay } from "./play.js";
import { applyResolvePrompt } from "./promptResolve.js";
import { applyRez, applyScore, canRez, canScore } from "./rezScore.js";
import { checkpoint } from "../phases/checkpoint.js";
import { advance } from "../phases/turn.js";
import {
  applyContinueEncounter,
  applyContinueMovement,
  applyJackOut,
  applyNoRez,
  startRun,
} from "../phases/run.js";
import { fireTriggers } from "../effects/triggers.js";
import type { GameState } from "../state/game.js";
import { rekeyFacedownInstalls } from "../state/hiddenIds.js";
import type { Action, ApplyResult, GameEvent, RuleViolation } from "./types.js";

const CLICK_CREDIT_COST = { clicks: 1, credits: 0 };

/**
 * Alternates triggers <-> system-phase-advancement (each can produce events
 * the other cares about — a trigger's effect might end a turn, and a phase
 * transition like "turn begins" is itself a trigger window) until the state
 * settles: no pending prompt/winner, and the last round produced no new
 * triggered events. Bounded defensively against a scripting bug creating a
 * trigger/phase cycle.
 */
function finalize(state: GameState, events: GameEvent[]): ApplyResult {
  const allEvents = [...events];
  const first = checkpoint(state, allEvents);
  let current = first.state;
  allEvents.push(...first.events);
  // Cards the checkpoint trashed are news to triggers too.
  let pendingEvents = [...events, ...first.events];

  for (let i = 0; i < 100; i++) {
    if (current.winner !== null) break;
    const triggered = fireTriggers(current, pendingEvents);
    allEvents.push(...triggered.events);
    const afterTriggers = checkpoint(triggered.state, allEvents);
    current = afterTriggers.state;
    allEvents.push(...afterTriggers.events);

    if (current.winner !== null || current.pendingPrompt !== null) break;
    const advanced = advance(current);
    allEvents.push(...advanced.events);
    const afterAdvance = checkpoint(advanced.state, allEvents);
    current = afterAdvance.state;
    allEvents.push(...afterAdvance.events);

    pendingEvents = [...afterTriggers.events, ...advanced.events, ...afterAdvance.events];
    if (pendingEvents.length === 0) break;
  }

  return { state: current, events: allEvents };
}

function fail(state: GameState, error: RuleViolation): ApplyResult {
  return { state, events: [], error };
}

/**
 * Applies one action, then runs the state forward through any deterministic
 * system phases (spec §3.4: immutable, never mutates `state`). Errors are
 * returned in `ApplyResult.error`, not thrown — an illegal action from a
 * well-behaved caller (UI or AI, both restricted to `legalActions`) should
 * never happen, but `apply` itself stays defensive.
 *
 * A card the action installs facedown from HQ (or another hidden pile) comes
 * out with a new instance id, in the state and the events alike — see
 * state/hiddenIds.ts.
 */
export function apply(state: GameState, action: Action): ApplyResult {
  const result = applyAction(state, action);
  if (result.error) return result;
  return rekeyFacedownInstalls(state, result.state, result.events);
}

function applyAction(state: GameState, action: Action): ApplyResult {
  if (state.winner !== null) return fail(state, { message: "Game is already over" });

  if (action.type === "resolve-prompt") {
    const result = applyResolvePrompt(state, action.optionId);
    if (result.error) return fail(state, result.error);
    return finalize(result.state, result.events);
  }

  if (state.pendingPrompt !== null) {
    return fail(state, { message: "A prompt is pending; only resolve-prompt is legal" });
  }

  // Defense in depth (spec §3.4: apply() stays defensive even though a
  // well-behaved caller only submits what legalActions offered): while a
  // run is active, no basic turn action is legal — only the run's own
  // decisions (rez/no-rez, break/pump/continue-encounter, jack-out/
  // continue-movement) are. legalActions() already enforces this by
  // construction; this is a backstop against a caller bypassing it.
  const RUN_SCOPED_ACTIONS = new Set(["rez", "no-rez", "break-subroutines", "pump-strength", "continue-encounter", "jack-out", "continue-movement"]);
  if (state.run !== null && !RUN_SCOPED_ACTIONS.has(action.type)) {
    return fail(state, { message: `A run is in progress; ${action.type} is not a run action` });
  }

  const side = state.turn.activePlayer;
  const isActionPhase = state.turn.phase === "corp-action" || state.turn.phase === "runner-action";

  switch (action.type) {
    case "click-credit": {
      if (!isActionPhase) return fail(state, { message: "Not an action phase" });
      if (!canAfford(state, side, CLICK_CREDIT_COST)) return fail(state, { message: "No clicks remaining" });
      let next = payClickCredit(state, side, CLICK_CREDIT_COST);
      next = gainCredits(next, side, 1);
      return finalize(next, [{ kind: "clicked-credit", side }]);
    }
    case "click-draw": {
      if (!isActionPhase) return fail(state, { message: "Not an action phase" });
      if (!canAfford(state, side, CLICK_CREDIT_COST)) return fail(state, { message: "No clicks remaining" });
      const next = payClickCredit(state, side, CLICK_CREDIT_COST);
      const drawn = side === "corp" ? drawForCorp(next, 1) : drawForRunner(next, 1);
      return finalize(drawn.state, [{ kind: "clicked-draw", side }, ...drawn.events]);
    }
    case "click-install": {
      if (!isActionPhase) return fail(state, { message: "Not an action phase" });
      const violation =
        side === "corp"
          ? canInstallCorp(state, action.cardId, action.destination)
          : canInstallRunner(state, action.cardId, action.hostTarget);
      if (violation) return fail(state, violation);
      const result = applyClickInstall(state, action);
      if (result.error) return fail(state, result.error);
      return finalize(result.state, result.events);
    }
    case "click-advance": {
      if (!isActionPhase || side !== "corp") return fail(state, { message: "Not the Corp's action phase" });
      const violation = canAdvance(state, action.cardId);
      if (violation) return fail(state, violation);
      const result = applyAdvance(state, action.cardId);
      return finalize(result.state, result.events);
    }
    case "click-trash-resource": {
      if (!isActionPhase || side !== "corp") return fail(state, { message: "Not the Corp's action phase" });
      const violation = canTrashResource(state, action.targetId);
      if (violation) return fail(state, violation);
      const result = applyTrashResource(state, action.targetId);
      return finalize(result.state, result.events);
    }
    case "click-remove-tag": {
      if (!isActionPhase || side !== "runner") return fail(state, { message: "Not the Runner's action phase" });
      const violation = canRemoveTag(state);
      if (violation) return fail(state, violation);
      const result = applyRemoveTag(state);
      return finalize(result.state, result.events);
    }
    case "click-purge": {
      if (!isActionPhase || side !== "corp") return fail(state, { message: "Not the Corp's action phase" });
      const violation = canPurge(state);
      if (violation) return fail(state, violation);
      const result = applyPurge(state);
      return finalize(result.state, result.events);
    }
    case "play": {
      if (!isActionPhase) return fail(state, { message: "Not an action phase" });
      const violation = canPlay(state, action.cardId);
      if (violation) return fail(state, violation);
      const result = applyPlay(state, action.cardId);
      return finalize(result.state, result.events);
    }
    case "rez": {
      const violation = canRez(state, action.cardId);
      if (violation) return fail(state, violation);
      const result = applyRez(state, action.cardId);
      return finalize(result.state, result.events);
    }
    case "score": {
      const violation = canScore(state, action.cardId);
      if (violation) return fail(state, violation);
      const result = applyScore(state, action.cardId);
      return finalize(result.state, result.events);
    }
    case "run": {
      if (!isActionPhase || side !== "runner") return fail(state, { message: "Not the Runner's action phase" });
      if (state.run !== null) return fail(state, { message: "A run is already in progress" });
      if (!canAfford(state, "runner", { clicks: 1, credits: 0 })) return fail(state, { message: "No clicks remaining" });
      const next = payClickCredit(state, "runner", { clicks: 1, credits: 0 });
      const result = startRun(next, action.serverId);
      return finalize(result.state, result.events);
    }
    case "pass": {
      if (state.turn.phase !== "corp-action" || state.corp.clicks > 0) {
        return fail(state, { message: "Only the window after the Corp's last click can be passed" });
      }
      return finalize({ ...state, turn: { ...state.turn, phase: "corp-discard" } }, []);
    }
    case "no-rez": {
      if (state.run?.phase !== "approach-ice" && state.run?.phase !== "approach-server") {
        return fail(state, { message: "Not approaching ice or the server" });
      }
      const result = applyNoRez(state);
      return finalize(result.state, result.events);
    }
    case "break-subroutines": {
      const violation = canBreakSubroutines(state, action.breakerId, action.abilityIndex, action.subroutineIndices);
      if (violation) return fail(state, violation);
      const result = applyBreakSubroutines(state, action.breakerId, action.abilityIndex, action.subroutineIndices);
      if (result.error) return fail(state, result.error);
      return finalize(result.state, result.events);
    }
    case "pump-strength": {
      const violation = canPumpStrength(state, action.breakerId, action.abilityIndex);
      if (violation) return fail(state, violation);
      const result = applyPumpStrength(state, action.breakerId, action.abilityIndex);
      if (result.error) return fail(state, result.error);
      return finalize(result.state, result.events);
    }
    case "continue-encounter": {
      if (state.run?.phase !== "encounter-ice") return fail(state, { message: "Not encountering ice" });
      const result = applyContinueEncounter(state);
      return finalize(result.state, result.events);
    }
    case "jack-out": {
      if (state.run?.phase !== "movement") return fail(state, { message: "Can only jack out during Movement" });
      const result = applyJackOut(state);
      return finalize(result.state, result.events);
    }
    case "continue-movement": {
      if (state.run?.phase !== "movement") return fail(state, { message: "Not in the Movement phase" });
      const result = applyContinueMovement(state);
      return finalize(result.state, result.events);
    }
    case "use-ability": {
      const violation = canUseAbility(state, action.cardId, action.abilityIndex);
      if (violation) return fail(state, violation);
      const result = applyUseAbility(state, action.cardId, action.abilityIndex);
      if (result.error) return fail(state, result.error);
      return finalize(result.state, result.events);
    }
  }
}
