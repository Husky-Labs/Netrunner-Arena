import { getCard, type CardCode } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import type { BreakAbility, PumpAbility } from "../cards/types.js";
import type { Condition } from "../effects/types.js";
import { currentEncounterIce, effectiveBreakerStrength, effectiveStrength } from "../phases/run.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import type { Side } from "../state/side.js";
import { canUseAbility } from "./ability.js";
import { canBreakSubroutines, canPumpStrength, effectiveCreditCost } from "./breaker.js";
import { runnerSpendableCredits } from "./costs.js";
import { canInstallCorp, canInstallRunner, installCost } from "./install.js";
import { memoryCostOf, memoryWithEveryProgramTrashed } from "./installRules.js";
import { canPlay } from "./play.js";
import { canRez, rezCostOf } from "./rezScore.js";

/** "Costs 4c and you have 1c." A cost check that fails with the credits there failed on clicks. */
function creditsShortfall(required: number, available: number): string {
  if (available >= required) return "Not enough clicks.";
  return `Costs ${required}c and you have ${available}c.`;
}

/** Why a program won't fit even with every installed program trashed to make room (CR §8.5.6c). */
function memoryShortfallText(state: GameState, code: CardCode): string {
  const needed = memoryCostOf(code);
  if (state.runner.rig.programs.length === 0) {
    const { available, used } = state.runner.memoryUnits;
    return `Needs ${needed} MU and only ${available - used} MU is free.`;
  }
  return `Needs ${needed} MU; even after trashing every installed program, only ${memoryWithEveryProgramTrashed(state)} MU would be free.`;
}

/** "3c", or "3c + 2c for this run" while the run has credits of its own (Overclock). */
function runnerCreditsText(state: GameState): string {
  const runCredits = state.run?.runCredits ?? 0;
  return runCredits > 0 ? `${state.runner.credits}c + ${runCredits}c for this run` : `${state.runner.credits}c`;
}

/** A card the Runner could use against the ice being encountered, as the run panel lists it. */
export interface EncounterBreaker {
  breakerId: InstanceId;
  /** Current strength, this encounter's boosts included. Null for a Bioroid ice's own click-to-break ability, which has no strength gate, and for a card with no break ability (e.g. Leech), whose own strength doesn't matter. */
  strength: number | null;
  /** False when none of its break abilities can touch this ice (wrong subtype, or a trojan hosted elsewhere), so boosting it would be wasted. True for a card that only changes strength (e.g. Leech). */
  worksOnThisIce: boolean;
  /** Why it can't break a subroutine now in a way a boost won't fix. Null when it can break, or when boosting is the next step. */
  blockedReason: string | null;
  /** Each break ability's credit cost after discounts (e.g. Marjanah after a successful run), by ability index; null for a non-credit cost. */
  breakCreditCosts: (number | null)[];
}

export interface EncounterBreakers {
  iceId: InstanceId;
  iceStrength: number;
  unbrokenSubroutines: number;
  breakers: EncounterBreaker[];
}

function boostCostText(state: GameState, pump: PumpAbility | undefined): string {
  if (!pump) return "It can't boost.";
  // Leech lowers the ice's strength rather than raising its own.
  const doing = pump.target === "encounteredIce" ? "Lowering the ice's strength" : "Boosting";
  if ("credits" in pump.cost) return `${doing} costs ${pump.cost.credits}c and you have ${runnerCreditsText(state)}.`;
  return `${doing} needs ${pump.cost.virusCounters} hosted virus counter${pump.cost.virusCounters === 1 ? "" : "s"}.`;
}

/**
 * Every card the Runner could use against the ice being encountered, with
 * enough to explain the choice: its strength against the ice's, whether it
 * breaks this kind of ice at all, and why it can't break right now. Like
 * `explainCardUnavailable`, this never decides what's legal; it re-runs the
 * same `can*` checks `legalActions` uses and turns the answer into words.
 * Everything it reads is public during an encounter (the ice is rezzed).
 * Null outside an encounter.
 */
export function encounterBreakers(state: GameState): EncounterBreakers | null {
  if (state.run?.phase !== "encounter-ice") return null;
  const iceId = currentEncounterIce(state);
  if (!iceId) return null;
  const iceCard = state.cards[iceId]!;
  const iceSubtypes = getCard(iceCard.code).subtypes;
  const broken = new Set(state.run.brokenSubroutines[iceId] ?? []);
  const unbrokenSubroutines = (getCardScript(iceCard.code)?.subroutines ?? []).filter((_, i) => !broken.has(i)).length;
  const iceStrength = effectiveStrength(state, iceId);

  const breakers: EncounterBreaker[] = [];
  for (const breakerId of [...state.runner.rig.programs, iceId]) {
    const script = getCardScript(state.cards[breakerId]!.code);
    const isIce = breakerId === iceId;
    const breaks = (script?.breakAbilities ?? []).map((ability, index) => ({ ability, index }));
    const pumps = isIce ? [] : (script?.pumpAbilities ?? []);
    if (isIce ? !breaks.some(({ ability }) => ability.selfBreak) : breaks.length === 0 && pumps.length === 0) continue;

    const fits = (ability: BreakAbility) =>
      (!ability.subtypeFilter || ability.subtypeFilter.some((t) => iceSubtypes.includes(t))) &&
      (!ability.requiresHostedOnCurrentIce || state.cards[breakerId]!.hostedOn === iceId);
    const fitting = breaks.filter(({ ability }) => fits(ability));
    const worksOnThisIce = breaks.length === 0 || fitting.length > 0;
    const canBoost = pumps.some((_, i) => !canPumpStrength(state, breakerId, i));
    // A card that breaks without regard to strength (Botulus, from its host ice) or doesn't break at all (Leech) has no strength worth showing.
    const ignoresStrength = breaks.every(({ ability }) => ability.requiresHostedOnCurrentIce || ability.selfBreak);
    const strength = isIce || ignoresStrength ? null : effectiveBreakerStrength(state, breakerId);

    let blockedReason: string | null = null;
    if (!worksOnThisIce) {
      const filter = breaks.find(({ ability }) => ability.subtypeFilter)?.ability.subtypeFilter;
      blockedReason = filter ? `Only breaks ${filter.join(" or ")} ice.` : "Only breaks the ice it's hosted on.";
    } else if (unbrokenSubroutines === 0) {
      blockedReason = "Every subroutine is already broken.";
    } else if (fitting.length === 0) {
      if (!canBoost) blockedReason = boostCostText(state, pumps[0]);
    } else if (fitting.every(({ index }) => canBreakSubroutines(state, breakerId, index))) {
      const { ability, index } = fitting[0]!;
      const message = canBreakSubroutines(state, breakerId, index)!.message;
      if (message === "Icebreaker strength is too low to interface with this ice") {
        if (!canBoost) blockedReason = `Strength ${strength}, needs ${iceStrength}. ${boostCostText(state, pumps[0])}`;
      } else if (message === "Cannot afford") {
        blockedReason = `Breaking costs ${effectiveCreditCost(state, ability)}c and you have ${runnerCreditsText(state)}.`;
      } else if (message === "Not enough hosted virus counters") {
        blockedReason = "Not enough hosted virus counters to break.";
      } else if (message === "Not enough clicks") {
        blockedReason = "No clicks left to break with.";
      } else {
        blockedReason = message;
      }
    }

    breakers.push({
      breakerId,
      strength,
      worksOnThisIce,
      blockedReason,
      breakCreditCosts: breaks.map(({ ability }) => ("credits" in ability.cost ? effectiveCreditCost(state, ability) : null)),
    });
  }

  return { iceId, iceStrength, unbrokenSubroutines, breakers };
}

/** A play condition as the rule it states, for a card it keeps from being played. */
function playConditionText(condition: Condition): string {
  switch (condition.kind) {
    case "runnerTagged":
      return "Play only if the Runner is tagged.";
    case "madeSuccessfulRunLastTurn":
      return "Play only if the Runner made a successful run during their last turn.";
    default:
      return "This card's play condition isn't met.";
  }
}

/**
 * A short, human-readable reason a selected card currently offers no
 * actions — shown under "No actions available" in the card popup
 * (ActionMenu) so "why can't I do anything with this?" doesn't require the
 * player to guess or go compute it themselves. Deliberately NOT part of the
 * authoritative `legalActions()` surface (spec §3.4): this never decides
 * what's legal, it only explains a decision `legalActions` (via each
 * action's own `can*` check) already made, by re-running that same check
 * and turning its `RuleViolation` into something friendlier when the
 * blocker is affordability specifically — the most common thing a player
 * can't already see for themselves (clicks and rez status are visible on
 * the board; "this costs 4 and I have 1" usually isn't, without doing the
 * subtraction), and memory, which gets its numbers too. Every other
 * violation reason is surfaced verbatim, since those messages (e.g.
 * "Already used this turn", "Limit 1 console per player") are already
 * specific.
 *
 * Only covers the ONE action a card's zone/type would naturally offer
 * (install, play, ability, or rez) — enough for the common "I selected a
 * card and got nothing" case. Returns null when the card isn't presently
 * eligible for even that lookup (wrong side's turn, no such ability, etc.),
 * leaving the generic "no actions" message as the only text shown.
 */
export function explainCardUnavailable(state: GameState, side: Side, cardId: InstanceId): string | null {
  const card = state.cards[cardId];
  if (!card) return null;
  if (state.turn.activePlayer !== side) return null;
  const def = getCard(card.code);
  const available = side === "corp" ? state.corp.credits : runnerSpendableCredits(state);

  const handZone = side === "corp" ? "hq" : "grip";
  const installTypes = side === "corp" ? ["agenda", "asset", "upgrade", "ice"] : ["program", "hardware", "resource"];
  if (card.zone.kind === handZone && installTypes.includes(def.typeCode)) {
    const violation = side === "corp" ? canInstallCorp(state, cardId, { newRemote: true }) : canInstallRunner(state, cardId);
    if (violation?.message === "Cannot afford install cost") {
      return creditsShortfall(installCost(state, card.code), available);
    }
    if (violation?.message === "Not enough memory units") return memoryShortfallText(state, card.code);
    return violation?.message ?? null;
  }

  const playType = side === "corp" ? "operation" : "event";
  if (card.zone.kind === handZone && def.typeCode === playType) {
    const violation = canPlay(state, cardId);
    if (violation?.message === "Cannot afford play cost") {
      return creditsShortfall(def.cost ?? 0, available);
    }
    const playCondition = getCardScript(card.code)?.playCondition;
    if (playCondition && violation?.message === "This card's play condition isn't met") return playConditionText(playCondition);
    return violation?.message ?? null;
  }

  const installedZoneKinds = new Set(["server-ice", "server-root", "rig-program", "rig-hardware", "rig-resource"]);
  if (installedZoneKinds.has(card.zone.kind)) {
    const abilities = getCardScript(card.code)?.abilities;
    if (abilities && abilities.length > 0) {
      // Several abilities can each have their own blocker; prefer surfacing
      // one that's blocked purely on credits (the case this exists for),
      // falling back to the first ability's own reason otherwise.
      let fallback: string | null = null;
      for (let i = 0; i < abilities.length; i++) {
        const violation = canUseAbility(state, cardId, i);
        if (!violation) continue;
        if (violation.message === "Cannot afford this ability") {
          return creditsShortfall(abilities[i]!.cost.credits ?? 0, available);
        }
        fallback ??= violation.message;
      }
      if (fallback) return fallback;
    }
    if (side === "corp" && !card.rezzed && card.zone.kind === "server-root") {
      const violation = canRez(state, cardId);
      if (violation?.message === "Cannot afford rez cost") {
        return creditsShortfall(rezCostOf(state, def), state.corp.credits);
      }
      return violation?.message ?? null;
    }
  }

  return null;
}
