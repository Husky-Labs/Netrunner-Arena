import { getCard, type CardCode } from "@netrunner/data";
import { chooseAction as genericChooseAction, type ScoreBonus } from "../bot.js";
import { evaluate, evaluateSimple } from "../eval.js";
import type { Difficulty } from "../types.js";
import {
  apply,
  getCardScript,
  view,
  type Action,
  type Effect,
  type GameState,
  type InstallDestination,
  type InstanceId,
  type PlayerView,
  type RngState,
} from "@netrunner/engine";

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

type EffectOption = { id: string; effect?: Effect };

/** The prompt a Corp install raises to trash cards already in the server first (CR §8.5.6); its "Done" finishes the install. */
function isInstallTrashPrompt(corpView: PlayerView): boolean {
  const prompt = corpView.pendingPrompt;
  if (prompt?.player !== "corp" || !prompt.kind.startsWith("choose-card")) return false;
  return (prompt.options as EffectOption[]).some((o) => o.id === "done" && o.effect?.kind === "finishCorpInstall");
}

/** The card an action installs and where: the install action, or a destination picked in an effect's install prompt (Ansel 1.0). */
function installOf(corpView: PlayerView, action: Action): { cardId: InstanceId; destination: InstallDestination } | null {
  if (action.type === "click-install") return action.destination ? { cardId: action.cardId, destination: action.destination } : null;
  if (action.type !== "resolve-prompt") return null;
  const option = (corpView.pendingPrompt?.options as EffectOption[] | undefined)?.find((o) => o.id === action.optionId);
  const effect = option?.effect;
  if (effect?.kind !== "applyCardAction" || effect.action.kind !== "installTo") return null;
  return { cardId: effect.cardId, destination: effect.action.destination };
}

function isAgendaOrAsset(corpView: PlayerView, cardId: InstanceId): boolean {
  const code = corpView.cards[cardId]?.code;
  return !!code && ["agenda", "asset"].includes(getCard(code as CardCode).typeCode);
}

/**
 * Whether an install would trash a card worth keeping to make room: an
 * agenda or asset in a remote's root goes when another is installed there
 * (CR §8.5.6). Worth keeping is an agenda, a card with advancement
 * counters, or one the Corp paid to rez. To the evaluator, a root that
 * still holds a card looks the same, so it can't see the loss.
 */
function replacesCardWorthKeeping(corpView: PlayerView, action: Action): boolean {
  const install = installOf(corpView, action);
  if (!install || !("serverId" in install.destination) || !isAgendaOrAsset(corpView, install.cardId)) return false;
  const replaced = corpView.corp.servers[install.destination.serverId]?.root.find((id) => isAgendaOrAsset(corpView, id));
  const card = replaced ? corpView.cards[replaced] : undefined;
  if (!card?.code) return false;
  return getCard(card.code as CardCode).typeCode === "agenda" || card.counters.advancement > 0 || card.rezzed;
}

/**
 * An install into a server with cards in it stops at the trash prompt, before
 * the install cost is paid. Scored as it stands, installing ice over other
 * ice would look free; this scores it as the bot finishes it, trashing nothing.
 */
function finishedInstallBonus(difficulty: Difficulty): ScoreBonus {
  const score = (state: GameState) => (difficulty === "easy" ? evaluateSimple : evaluate)(view(state, "corp"), "corp");
  return (action, result) => {
    if (action.type !== "click-install" && action.type !== "resolve-prompt") return 0;
    if (!isInstallTrashPrompt(view(result.state, "corp"))) return 0;
    const finished = apply(result.state, { type: "resolve-prompt", optionId: "done" });
    return finished.error ? 0 : score(finished.state) - score(result.state);
  };
}

export function chooseCorpAction(state: GameState, actions: readonly Action[], difficulty: Difficulty, botRng: RngState): { action: Action; botRng: RngState } {
  const rez = approachTriggerRez(state, actions);
  if (rez) return { action: rez, botRng };
  const corpView = view(state, "corp");
  // Trash nothing more when installing. Trashing ice to lower an ice install
  // cost always loses more (an installed ice) than it saves (a credit).
  if (isInstallTrashPrompt(corpView)) {
    const done = actions.find((a) => a.type === "resolve-prompt" && a.optionId === "done");
    if (done) return { action: done, botRng };
  }
  const keeping = actions.filter((a) => !replacesCardWorthKeeping(corpView, a));
  const kept = keeping.length > 0 ? keeping : actions;
  const safeActions = difficulty === "hard" ? kept : kept.filter((a) => !isUnprotectedAgendaInstall(state, a));
  const candidates = safeActions.length > 0 ? safeActions : kept;
  return genericChooseAction(state, "corp", candidates, difficulty, botRng, finishedInstallBonus(difficulty));
}
