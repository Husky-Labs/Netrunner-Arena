import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import type { Side } from "../state/side.js";
import { canUseAbility } from "./ability.js";
import { canInstallCorp, canInstallRunner, installCost } from "./install.js";
import { canPlay } from "./play.js";
import { canRez, rezCostOf } from "./rezScore.js";

function creditsShortfall(required: number, available: number): string {
  return `Only ${available} of ${required} required credit${required === 1 ? "" : "s"} available.`;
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
 * subtraction). Every other violation reason is surfaced verbatim, since
 * those messages (e.g. "Already used this turn", "Not enough memory
 * units") are already specific.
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
  const own = side === "corp" ? state.corp : state.runner;

  const handZone = side === "corp" ? "hq" : "grip";
  const installTypes = side === "corp" ? ["agenda", "asset", "upgrade", "ice"] : ["program", "hardware", "resource"];
  if (card.zone.kind === handZone && installTypes.includes(def.typeCode)) {
    const violation = side === "corp" ? canInstallCorp(state, cardId, { newRemote: true }) : canInstallRunner(state, cardId);
    if (violation?.message === "Cannot afford install cost") {
      return creditsShortfall(installCost(state, card.code), own.credits);
    }
    return violation?.message ?? null;
  }

  const playType = side === "corp" ? "operation" : "event";
  if (card.zone.kind === handZone && def.typeCode === playType) {
    const violation = canPlay(state, cardId);
    if (violation?.message === "Cannot afford play cost") {
      return creditsShortfall(def.cost ?? 0, own.credits);
    }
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
          return creditsShortfall(abilities[i]!.cost.credits ?? 0, own.credits);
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
