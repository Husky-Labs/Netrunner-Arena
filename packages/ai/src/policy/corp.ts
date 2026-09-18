import { getCard, type CardCode } from "@netrunner/data";
import { chooseAction as genericChooseAction, type ScoreBonus } from "../bot.js";
import { canEndTheRun } from "../cardFacts.js";
import { CORP_HQ_CARDS_WANTED, evaluate, WEIGHTS } from "../eval.js";
import type { Difficulty } from "../types.js";
import { rezOnApproach, runnerReplyLoss, type ReplyCache } from "./corpSearch.js";
import { mulliganAction } from "./mulligan.js";
import {
  isEffectPrompt,
  type EffectOption,
  activeUniqueCopy,
  apply,
  getCardScript,
  isRemoteId,
  legalActions,
  view,
  type Action,
  type GameState,
  type InstallDestination,
  type InstanceId,
  type PlayerView,
  type RngState,
  type ServerId,
} from "@netrunner/engine";

/**
 * Corp policy (spec §9.3): tactical gates on top of the generic 1-ply
 * evaluator, and at Normal and Hard a shallow search at the decisions that
 * need it (`replyBonus`, corpSearch.ts). The first gate: "never install an
 * agenda in an unprotected remote unless it can be scored this turn." A relaxed version of this gate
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
  // Scoring is free, and an agenda advanced with the last click is scored in
  // the window after it.
  const advancementNeeded = def.advancementCost;
  const clicksAfterInstall = state.corp.clicks - 1;
  const canFastAdvance = clicksAfterInstall >= advancementNeeded && state.corp.credits >= advancementNeeded;
  return !canFastAdvance;
}

/** The prompt a Corp install raises to trash cards already in the server first (CR §8.5.6); its "Done" finishes the install. */
function isInstallTrashPrompt(corpView: PlayerView): boolean {
  const prompt = corpView.pendingPrompt;
  if (prompt?.player !== "corp" || !isEffectPrompt(prompt) || !prompt.kind.startsWith("choose-card")) return false;
  return prompt.options.some((o) => o.id === "done" && o.effect.kind === "finishCorpInstall");
}

/** The card an action installs and where: the install action, or a destination picked in an effect's install prompt (Ansel 1.0). */
function installOf(corpView: PlayerView, action: Action): { cardId: InstanceId; destination: InstallDestination } | null {
  if (action.type === "click-install") return action.destination ? { cardId: action.cardId, destination: action.destination } : null;
  if (action.type !== "resolve-prompt") return null;
  const prompt = corpView.pendingPrompt;
  const option = prompt && isEffectPrompt(prompt) ? prompt.options.find((o) => o.id === action.optionId) : undefined;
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
 * (CR §8.5.6). An agenda, a card with advancement counters, or one the Corp
 * paid to rez is always worth keeping. An asset is worth keeping from
 * another asset too: a new remote holds the new one without losing a card
 * (issue #34). Only an agenda may take an unrezzed asset's place, to use
 * the ice already in front of it. To the evaluator, a root that still holds
 * a card looks the same, so it can't see the loss.
 */
function replacesCardWorthKeeping(corpView: PlayerView, action: Action): boolean {
  const install = installOf(corpView, action);
  if (!install || !("serverId" in install.destination) || !isAgendaOrAsset(corpView, install.cardId)) return false;
  const replaced = corpView.corp.servers[install.destination.serverId]?.root.find((id) => isAgendaOrAsset(corpView, id));
  const card = replaced ? corpView.cards[replaced] : undefined;
  if (!card?.code) return false;
  if (getCard(card.code as CardCode).typeCode === "agenda" || card.counters.advancement > 0 || card.rezzed) return true;
  return getCard(corpView.cards[install.cardId]!.code as CardCode).typeCode === "asset";
}

/**
 * Discarding an agenda to hand size, which hands it to the Runner in
 * Archives. Every card left in HQ looks the same to the evaluator, so
 * without this the discard is a coin flip.
 */
function discardsAgenda(corpView: PlayerView, action: Action): boolean {
  if (corpView.pendingPrompt?.kind !== "discard-to-hand-size" || action.type !== "resolve-prompt") return false;
  const code = corpView.cards[action.optionId as InstanceId]?.code;
  return !!code && getCard(code as CardCode).typeCode === "agenda";
}

/** The unrezzed installed ice a prompt option rezzes ignoring all costs (Send a Message), or null. */
function freeIceRezOf(corpView: PlayerView, option: EffectOption): { cardId: InstanceId; serverId: ServerId } | null {
  const first = option.effect.kind === "sequence" ? option.effect.effects[0] : option.effect;
  if (first?.kind !== "applyCardAction" || first.action.kind !== "rezIgnoringCost") return null;
  const card = corpView.cards[first.cardId];
  if (!card?.code || card.rezzed || card.zone.kind !== "server-ice") return null;
  return { cardId: first.cardId, serverId: card.zone.serverId };
}

/** What ice is worth rezzing for free: the rez cost it saves plus its subroutines (1 for one that can end the run, else 0.5), times what its server protects (a remote with an agenda or asset 3, HQ or R&D 2, anything else 1). */
function freeRezValue(corpView: PlayerView, cardId: InstanceId, serverId: ServerId): number {
  const code = corpView.cards[cardId]!.code as CardCode;
  const subroutines = (getCardScript(code)?.subroutines ?? []).reduce((sum, sub) => sum + (canEndTheRun(sub.effect) ? 1 : 0.5), 0);
  const server = corpView.corp.servers[serverId];
  const protects = server?.kind === "remote" && server.root.some((id) => isAgendaOrAsset(corpView, id)) ? 3 : serverId === "hq" || serverId === "rd" ? 2 : 1;
  const def = getCard(code);
  return (("cost" in def ? (def.cost ?? 0) : 0) + subroutines) * protects;
}

/**
 * A prompt to rez installed ice ignoring all costs: the most valuable ice,
 * never Done while there's ice to rez. To the evaluator a rez is only rezzed
 * ice (and rezzing weak ice reads as a less safe remote), so it declined or
 * took cheap ice over a Brân.
 */
function freeIceRez(corpView: PlayerView, actions: readonly Action[]): Action | null {
  const prompt = corpView.pendingPrompt;
  if (prompt?.player !== "corp" || !isEffectPrompt(prompt)) return null;
  let best: { action: Action; value: number } | null = null;
  for (const action of actions) {
    if (action.type !== "resolve-prompt") continue;
    const option = prompt.options.find((o) => o.id === action.optionId);
    const ice = option ? freeIceRezOf(corpView, option) : null;
    if (!ice) continue;
    const value = freeRezValue(corpView, ice.cardId, ice.serverId);
    if (!best || value > best.value) best = { action, value };
  }
  return best?.action ?? null;
}

/** The state after the bot answers an install's trash prompt with Done, or `state` itself when no such prompt is up. */
function finishInstall(state: GameState): GameState {
  if (!isInstallTrashPrompt(view(state, "corp"))) return state;
  const finished = apply(state, { type: "resolve-prompt", optionId: "done" });
  return finished.error ? state : finished.state;
}

/** How many of its own choices in a row (Predictive Planogram's) the bot looks through when scoring the action that raises them. */
const MAX_OWN_CHOICES = 2;

/**
 * The score of `state` once the bot has answered the prompts its own action
 * raised: an install's trash prompt with Done, and a choice of effects with
 * whichever scores best. Scored as it stands, installing ice over other ice
 * would look free, and an operation that asks what to gain (Predictive
 * Planogram) would look like a spent click that gains nothing.
 */
function settledScore(state: GameState, score: (s: GameState) => number, depth = MAX_OWN_CHOICES): number {
  const finished = finishInstall(state);
  const prompt = finished.pendingPrompt;
  if (depth === 0 || finished.run || prompt?.player !== "corp" || prompt.kind !== "effect-choice") return score(finished);
  let best = -Infinity;
  for (const action of legalActions(finished, "corp")) {
    if (action.type !== "resolve-prompt") continue;
    const result = apply(finished, action);
    if (!result.error) best = Math.max(best, settledScore(result.state, score, depth - 1));
  }
  return best === -Infinity ? score(finished) : best;
}

/**
 * What drawing added: `corpDrawnCard` for each card HQ gained, from `before`,
 * toward `CORP_HQ_CARDS_WANTED`. Only drawing counts, not the cards that
 * leave HQ: a card in HQ is there to be played or installed, and scoring
 * HQ's size would charge Hedge Fund for the card it is.
 */
function drawValue(before: GameState, after: GameState): number {
  const had = Math.min(before.corp.hq.length, CORP_HQ_CARDS_WANTED);
  return Math.max(0, Math.min(after.corp.hq.length, CORP_HQ_CARDS_WANTED) - had) * WEIGHTS.corpDrawnCard;
}

/** Scores an action by what it draws and by the state after the bot answers the prompts it raises (`settledScore`). */
function settledBonus(state: GameState): ScoreBonus {
  const evaluated = (s: GameState) => evaluate(view(s, "corp"), "corp");
  const score = (s: GameState) => evaluated(s) + drawValue(state, s);
  return (_action, result) => (result.state.pendingPrompt ? settledScore(result.state, score) - evaluated(result.state) : drawValue(state, result.state));
}

/** The decisions worth a look at the Runner's reply: an install into a remote, an advance, a score. */
function isSearched(action: Action): boolean {
  if (action.type === "click-advance" || action.type === "score") return true;
  if (action.type !== "click-install" || !action.destination) return false;
  return "newRemote" in action.destination || isRemoteId(action.destination.serverId);
}

/**
 * On an action-phase decision that offers a searched action (Normal and
 * Hard), charges each candidate what the Runner's likely reply would take
 * (corpSearch.ts). A searched candidate is charged for the state it leaves;
 * any other is charged for the state as it stands, so it stays 1-ply.
 */
function replyBonus(state: GameState, candidates: readonly Action[], difficulty: Difficulty): ScoreBonus | null {
  if (difficulty === "easy" || state.run || state.pendingPrompt || state.turn.phase !== "corp-action") return null;
  if (!candidates.some(isSearched)) return null;
  const cache: ReplyCache = new Map();
  let standing: number | null = null;
  return (action, result) => {
    if (isSearched(action)) return -runnerReplyLoss(finishInstall(result.state), cache);
    standing ??= runnerReplyLoss(state, cache);
    return -standing;
  };
}

/**
 * The share of its action-phase decisions the Easy Corp takes the next-best
 * action on. Easy is Normal without the search or rezzing ice on approach,
 * and with these mistakes, so it still builds a board (issue #48).
 */
const EASY_CORP_MISTAKE_RATE = 0.4;

export function chooseCorpAction(state: GameState, actions: readonly Action[], difficulty: Difficulty, botRng: RngState): { action: Action; botRng: RngState } {
  const mulligan = mulliganAction(state, "corp", actions);
  if (mulligan) return { action: mulligan, botRng };
  // The window after the last click (CR §5.6.2a): score what can be scored, then pass.
  if (actions.some((a) => a.type === "pass")) {
    return { action: actions.find((a) => a.type === "score") ?? actions.find((a) => a.type === "pass")!, botRng };
  }
  // Easy rezzes only the approach-triggered upgrades; ice it leaves to the evaluator.
  const rez = rezOnApproach(state, actions, difficulty !== "easy");
  if (rez) return { action: rez, botRng };
  const corpView = view(state, "corp");
  const freeRez = freeIceRez(corpView, actions);
  if (freeRez) return { action: freeRez, botRng };
  // Trash nothing more when installing. Trashing ice to lower an ice install
  // cost always loses more (an installed ice) than it saves (a credit).
  if (isInstallTrashPrompt(corpView)) {
    const done = actions.find((a) => a.type === "resolve-prompt" && a.optionId === "done");
    if (done) return { action: done, botRng };
  }
  const keeping = actions.filter(
    (a) => !replacesCardWorthKeeping(corpView, a) && !discardsAgenda(corpView, a) && !(a.type === "rez" && activeUniqueCopy(corpView, a.cardId))
  );
  const kept = keeping.length > 0 ? keeping : actions;
  const safeActions = difficulty === "hard" ? kept : kept.filter((a) => !isUnprotectedAgendaInstall(state, a));
  const candidates = safeActions.length > 0 ? safeActions : kept;
  const settled = settledBonus(state);
  const reply = replyBonus(state, candidates, difficulty);
  const bonus: ScoreBonus = reply ? (action, result) => settled(action, result) + reply(action, result) : settled;
  const actionPhase = !state.run && !state.pendingPrompt && state.turn.phase === "corp-action";
  const mistakeRate = difficulty === "easy" && actionPhase ? EASY_CORP_MISTAKE_RATE : 0;
  return genericChooseAction(state, "corp", candidates, difficulty, botRng, bonus, mistakeRate);
}
