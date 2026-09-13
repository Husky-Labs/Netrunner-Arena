import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import type { BreakAbility, PumpAbility } from "../cards/types.js";
import type { CardInstance } from "../state/card.js";
import { evaluateCondition } from "../effects/resolve.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { countInstalledIcebreakers, currentEncounterIce, effectiveBreakerStrength, effectiveStrength } from "../phases/run.js";
import type { GameEvent, RuleViolation } from "./types.js";

/** Applies a BreakAbility's costDiscount (e.g. Marjanah) if its condition holds; a no-op for a virusCounters cost. */
export function effectiveCreditCost(state: GameState, ability: BreakAbility): number {
  if (!("credits" in ability.cost)) return 0;
  if (ability.costDiscount && evaluateCondition(state, ability.costDiscount.condition)) {
    return Math.max(0, ability.cost.credits - ability.costDiscount.amount);
  }
  return ability.cost.credits;
}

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

/** Every way of picking `size` of `items`, keeping their order. */
function combinations<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  const result: T[][] = [];
  items.forEach((item, i) => {
    for (const rest of combinations(items.slice(i + 1), size - 1)) result.push([item, ...rest]);
  });
  return result;
}

/**
 * The choices of subroutines one use of a break ability could break: all the
 * eligible ones when it can take them all, otherwise each way of picking
 * `maxSubs` of them — so the Runner breaks Brân 1.0's "End the run" rather
 * than whichever subroutine happens to come first. Empty when it can break
 * nothing on the encountered ice.
 */
export function breakChoices(state: GameState, breakerId: InstanceId, abilityIndex: number): number[][] {
  const iceId = currentEncounterIce(state);
  const found = getBreakAbility(state, breakerId, abilityIndex);
  if (!iceId || !found) return [];
  const eligible = eligibleSubroutines(state, iceId, found.ability.subtypeFilter);
  if (eligible.length === 0) return [];
  if (eligible.length <= found.ability.maxSubs) return [eligible];
  return combinations(eligible, found.ability.maxSubs);
}

function getBreakAbility(
  state: GameState,
  breakerId: InstanceId,
  abilityIndex: number
): { breaker: CardInstance; ability: BreakAbility } | null {
  const breaker = state.cards[breakerId];
  if (!breaker) return null;
  const ability = getCardScript(breaker.code)?.breakAbilities?.[abilityIndex];
  if (!ability) return null;
  // Bioroid ice's own "Lose [click]: break 1 subroutine on this ice" — the
  // "breaker" is the ice itself (installed on the Corp's side), not a
  // Runner rig program.
  if (ability.selfBreak) return breaker.zone.kind === "server-ice" ? { breaker, ability } : null;
  return breaker.zone.kind === "rig-program" ? { breaker, ability } : null;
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

export function canBreakSubroutines(
  state: GameState,
  breakerId: InstanceId,
  abilityIndex: number,
  subroutineIndices?: readonly number[]
): RuleViolation | null {
  if (!state.run || state.run.phase !== "encounter-ice") return { message: "Not encountering ice" };
  const iceId = currentEncounterIce(state);
  if (!iceId) return { message: "No ice to break" };
  const found = getBreakAbility(state, breakerId, abilityIndex);
  if (!found) return { message: "No such break ability" };

  if (found.ability.requiresHostedOnCurrentIce) {
    if (found.breaker.hostedOn !== iceId) return { message: "Must be hosted on the ice being encountered" };
  } else if (found.ability.selfBreak) {
    if (breakerId !== iceId) return { message: "Must be the ice currently being encountered" };
  } else if (effectiveBreakerStrength(state, breakerId) < effectiveStrength(state, iceId)) {
    return { message: "Icebreaker strength is too low to interface with this ice" };
  }

  if ("credits" in found.ability.cost) {
    if (state.runner.credits < effectiveCreditCost(state, found.ability)) return { message: "Cannot afford" };
  } else if ("virusCounters" in found.ability.cost) {
    if (found.breaker.counters.virus < found.ability.cost.virusCounters) return { message: "Not enough hosted virus counters" };
  } else {
    if (state.runner.clicks < found.ability.cost.clicks) return { message: "Not enough clicks" };
  }
  const eligible = eligibleSubroutines(state, iceId, found.ability.subtypeFilter);
  if (eligible.length === 0) return { message: "No eligible subroutines to break" };
  if (subroutineIndices) {
    const unique = new Set(subroutineIndices);
    if (
      unique.size === 0 ||
      unique.size !== subroutineIndices.length ||
      unique.size > found.ability.maxSubs ||
      subroutineIndices.some((i) => !eligible.includes(i))
    ) {
      return { message: "Those subroutines can't be broken with this ability" };
    }
  }
  return null;
}

/** Breaks `subroutineIndices` when given (see `breakChoices`), otherwise the first eligible subroutines the ability can take. */
export function applyBreakSubroutines(
  state: GameState,
  breakerId: InstanceId,
  abilityIndex: number,
  subroutineIndices?: readonly number[]
): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canBreakSubroutines(state, breakerId, abilityIndex, subroutineIndices);
  if (violation) return { state, events: [], error: violation };
  const iceId = currentEncounterIce(state)!;
  const found = getBreakAbility(state, breakerId, abilityIndex)!;
  const toBreak = subroutineIndices
    ? [...subroutineIndices]
    : eligibleSubroutines(state, iceId, found.ability.subtypeFilter).slice(0, found.ability.maxSubs);
  const existing = state.run!.brokenSubroutines[iceId] ?? [];

  let next: GameState;
  if ("credits" in found.ability.cost) {
    next = { ...state, runner: { ...state.runner, credits: state.runner.credits - effectiveCreditCost(state, found.ability) } };
  } else if ("virusCounters" in found.ability.cost) {
    next = {
      ...state,
      cards: {
        ...state.cards,
        [breakerId]: {
          ...found.breaker,
          counters: { ...found.breaker.counters, virus: found.breaker.counters.virus - found.ability.cost.virusCounters },
        },
      },
    };
  } else {
    next = { ...state, runner: { ...state.runner, clicks: state.runner.clicks - found.ability.cost.clicks } };
  }
  next = { ...next, run: { ...next.run!, brokenSubroutines: { ...next.run!.brokenSubroutines, [iceId]: [...existing, ...toBreak] } } };
  // Mayfly's "when this run ends, trash this program" only follows a use of its break ability.
  const breaker = next.cards[breakerId]!;
  next = { ...next, cards: { ...next.cards, [breakerId]: { ...breaker, flags: { ...breaker.flags, usedBreakAbilityThisTurn: true } } } };
  return { state: next, events: [{ kind: "subroutines-broken", iceId, breakerId, indices: toBreak }] };
}

export function canPumpStrength(state: GameState, breakerId: InstanceId, abilityIndex: number): RuleViolation | null {
  if (!state.run || state.run.phase !== "encounter-ice") return { message: "Not encountering ice" };
  const found = getPumpAbility(state, breakerId, abilityIndex);
  if (!found) return { message: "No such pump ability" };
  if (found.ability.requiresHostedOnCurrentIce) {
    const iceId = currentEncounterIce(state);
    if (found.breaker.hostedOn !== iceId) return { message: "Must be hosted on the ice being encountered" };
  }
  if ("credits" in found.ability.cost) {
    if (state.runner.credits < found.ability.cost.credits) return { message: "Cannot afford" };
  } else if (found.breaker.counters.virus < found.ability.cost.virusCounters) {
    return { message: "Not enough hosted virus counters" };
  }
  return null;
}

/** The ability's own printed strengthBoost plus its per-installed-icebreaker term, if any (e.g. Unity). */
function dynamicStrengthBoost(state: GameState, ability: PumpAbility): number {
  return ability.strengthBoost + (ability.strengthBoostPerInstalledIcebreaker ?? 0) * countInstalledIcebreakers(state);
}

export function applyPumpStrength(
  state: GameState,
  breakerId: InstanceId,
  abilityIndex: number
): { state: GameState; events: GameEvent[]; error?: RuleViolation } {
  const violation = canPumpStrength(state, breakerId, abilityIndex);
  if (violation) return { state, events: [], error: violation };
  const found = getPumpAbility(state, breakerId, abilityIndex)!;
  const targetId = found.ability.target === "encounteredIce" ? currentEncounterIce(state)! : breakerId;
  const currentBoost = state.run!.strengthBoosts[targetId] ?? 0;
  const boostAmount = dynamicStrengthBoost(state, found.ability);

  let next: GameState =
    "credits" in found.ability.cost
      ? { ...state, runner: { ...state.runner, credits: state.runner.credits - found.ability.cost.credits } }
      : {
          ...state,
          cards: {
            ...state.cards,
            [breakerId]: {
              ...found.breaker,
              counters: { ...found.breaker.counters, virus: found.breaker.counters.virus - found.ability.cost.virusCounters },
            },
          },
        };
  next = {
    ...next,
    run: { ...next.run!, strengthBoosts: { ...next.run!.strengthBoosts, [targetId]: currentBoost + boostAmount } },
  };
  return { state: next, events: [{ kind: "strength-pumped", targetId, amount: boostAmount }] };
}
