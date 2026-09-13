import { getCard, type CardCode } from "@netrunner/data";
import { chooseAction as genericChooseAction } from "../bot.js";
import type { Difficulty } from "../types.js";
import { getCardScript, type Action, type GameState, type RngState } from "@netrunner/engine";

/**
 * Corp policy (spec §9.3): layers one explicit tactical gate on top of the
 * generic 1-ply evaluator — "never install an agenda in an unprotected
 * remote unless it can be scored this turn." A relaxed version of this gate
 * (only vetoing a naked install with zero clicks left to follow up with
 * ice) was tried and measured via the bot-vs-bot sim harness: it made Corp's
 * win rate *worse* (14% → 8% over 50 games at Normal/Normal, seed 1),
 * because the 1-ply evaluator can't see far enough ahead to notice a
 * same-turn-installed, still-unprotected agenda is about to be run next
 * turn — it only ever scores its own single candidate action. So the
 * stricter gate stays: at Normal, an agenda install is filtered out
 * entirely unless the remote already has ice or the Corp can fully advance
 * and score it in the same turn (fast-advance). Everything else in the
 * §9.3 sketch (ice assignment priority, score-window tracking, bluffing/
 * traps at Hard) is either an emergent property of the weighted evaluator
 * (see eval.ts's corpFeatures) or not yet implemented; this file is the
 * place to add more gates as they're needed, not a claim that the full
 * sketch is done.
 */
function isUnprotectedAgendaInstall(state: GameState, action: Action): boolean {
  if (action.type !== "click-install") return false;
  const card = state.cards[action.cardId];
  if (!card) return false;
  const def = getCard(card.code as CardCode);
  if (def.typeCode !== "agenda") return false;
  if (!action.destination) return false;

  const existingIce = "serverId" in action.destination ? (state.corp.servers[action.destination.serverId]?.ice.length ?? 0) : 0;
  if (existingIce > 0) return false; // already protected

  // Could it be scored the instant it lands? Only if the Corp already has
  // enough clicks+credits to fully advance it this turn (a fast-advance
  // line) — a rough check, not full fast-advance-chain reasoning. Agendas
  // have no install cost, so credits are unaffected by the install itself.
  const advancementNeeded = def.advancementCost;
  const clicksAfterInstall = state.corp.clicks - 1;
  const canFastAdvance = clicksAfterInstall >= advancementNeeded + 1 && state.corp.credits >= advancementNeeded;
  return !canFastAdvance;
}

/**
 * As the Runner approaches a server, the rez of an upgrade there that acts
 * on that approach (Manegarm Skunkworks, Anoetic Void). To the evaluator a
 * rez is only spent credits: the trigger that pays for it fires after this
 * decision, out of a 1-ply lookahead's sight.
 */
function approachTriggerRez(state: GameState, actions: readonly Action[]): Action | null {
  if (state.run?.phase !== "approach-server") return null;
  return (
    actions.find(
      (a) => a.type === "rez" && (getCardScript(state.cards[a.cardId]!.code)?.triggers ?? []).some((t) => t.window === "approached-server")
    ) ?? null
  );
}

export function chooseCorpAction(state: GameState, actions: readonly Action[], difficulty: Difficulty, botRng: RngState): { action: Action; botRng: RngState } {
  const rez = approachTriggerRez(state, actions);
  if (rez) return { action: rez, botRng };
  const safeActions = difficulty === "hard" ? actions : actions.filter((a) => !isUnprotectedAgendaInstall(state, a));
  const candidates = safeActions.length > 0 ? safeActions : actions;
  return genericChooseAction(state, "corp", candidates, difficulty, botRng);
}
