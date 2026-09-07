import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import type { BreakAbility, PumpAbility } from "../cards/types.js";
import type { CardInstance } from "../state/card.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { currentEncounterIce, effectiveBreakerStrength, effectiveStrength } from "../phases/run.js";
import type { GameEvent, RuleViolation } from "./types.js";

function eligibleSubroutines(state: GameState, iceId: InstanceId, subtypeFilter: readonly string[] | undefined): number[] {
  const iceCard = state.cards[iceId]!;
  const iceDef = getCard(iceCard.code);
  const script = getCardScript(iceCard.code);
  const subs = script?.subroutines ?? [];
  const broken = new Set(state.run?.brokenSubroutines[iceId] ?? []);
  const iceMatchesSubtype = !subtypeFilter || subtypeFilter.some((t) => iceDef.subtypes.includes(t));
  if (!iceMatchesSubtype) return [];
  return subs.map((_sub, index) => index).filter((i) => !broken.has(i));
}

function getBreakAbility(
  state: GameState,
  breakerId: InstanceId,
  abilityIndex: number
): { breaker: CardInstance; ability: BreakAbility } | null {
  const breaker = state.cards[breakerId];
  if (!breaker || breaker.zone.kind !== "rig-program") return null;
  const ability = getCardScript(breaker.code)?.breakAbilities?.[abilityIndex];
  return ability ? { breaker, ability } : null;
}

function getPumpAbility(
  state: GameState,
  breakerId: InstanceId,
  abilityIndex: number
): { breaker: CardInstance; ability: PumpAbility } | null {
  const breaker = state.cards[breakerId];
  if (!breaker || breaker.zone.kind !== "rig-program") return null;
  const ability = getCardScript(breaker.code)?.pumpAbilities?.[abilityIndex];
  return ability ? { breaker, ability } : null;
}

export function canBreakSubroutines(state: GameState, breakerId: InstanceId, abilityIndex: number): RuleViolation | null {
  if (!state.run || state.run.phase !== "encounter-ice") return { message: "Not encountering ice" };
  const iceId = currentEncounterIce(state);
  if (!iceId) return { message: "No ice to break" };
  const found = getBreakAbility(state, breakerId, abilityIndex);
  if (!found) return { message: "No such break ability" };
  if (effectiveBreakerStrength(state, breakerId) < effectiveStrength(state, iceId)) {
    return { message: "Icebreaker strength is too low to interface with this ice" };
  }
  if (state.runner.credits < found.ability.cost.credits) return { message: "Cannot afford" };
  if (eligibleSubroutines(state, iceId, found.ability.subtypeFilter).length === 0) {
    return { message: "No eligible subroutines to break" };
  }
  return null;
}

export function applyBreakSubroutines(
  state: GameState,
  breakerId: InstanceId,
  abilityIndex: number
): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canBreakSubroutines(state, breakerId, abilityIndex);
  if (violation) return { state, events: [], error: violation };
  const iceId = currentEncounterIce(state)!;
  const found = getBreakAbility(state, breakerId, abilityIndex)!;
  const toBreak = eligibleSubroutines(state, iceId, found.ability.subtypeFilter).slice(0, found.ability.maxSubs);
  const existing = state.run!.brokenSubroutines[iceId] ?? [];
  const next: GameState = {
    ...state,
    runner: { ...state.runner, credits: state.runner.credits - found.ability.cost.credits },
    run: { ...state.run!, brokenSubroutines: { ...state.run!.brokenSubroutines, [iceId]: [...existing, ...toBreak] } },
  };
  return { state: next, events: [{ kind: "subroutines-broken", iceId, breakerId, indices: toBreak }] };
}

export function canPumpStrength(state: GameState, breakerId: InstanceId, abilityIndex: number): RuleViolation | null {
  if (!state.run || state.run.phase !== "encounter-ice") return { message: "Not encountering ice" };
  const found = getPumpAbility(state, breakerId, abilityIndex);
  if (!found) return { message: "No such pump ability" };
  if (state.runner.credits < found.ability.cost.credits) return { message: "Cannot afford" };
  return null;
}

export function applyPumpStrength(
  state: GameState,
  breakerId: InstanceId,
  abilityIndex: number
): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canPumpStrength(state, breakerId, abilityIndex);
  if (violation) return { state, events: [], error: violation };
  const found = getPumpAbility(state, breakerId, abilityIndex)!;
  const currentBoost = state.run!.strengthBoosts[breakerId] ?? 0;
  const next: GameState = {
    ...state,
    runner: { ...state.runner, credits: state.runner.credits - found.ability.cost.credits },
    run: {
      ...state.run!,
      strengthBoosts: { ...state.run!.strengthBoosts, [breakerId]: currentBoost + found.ability.strengthBoost },
    },
  };
  return { state: next, events: [{ kind: "strength-pumped", breakerId, amount: found.ability.strengthBoost }] };
}
