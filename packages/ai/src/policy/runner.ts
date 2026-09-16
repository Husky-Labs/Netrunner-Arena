import { getCard, type CardCode } from "@netrunner/data";
import {
  ACCESS_ORDER_DECK_OPTION,
  supersededByActivating,
  apply,
  encounterBreakers,
  getCardScript,
  view,
  type Action,
  type ApplyResult,
  type Effect,
  type GameState,
  type InstanceId,
  type PlayerView,
  type RedactedCard,
  type RngState,
  type ServerId,
} from "@netrunner/engine";
import { chooseAction as genericChooseAction, type Difficulty } from "../bot.js";
import { EASY_RUNNER_GRIP_WANTED, evaluatorFor, WEIGHTS } from "../eval.js";
import { isEconomy, mulliganAction } from "./mulligan.js";

/**
 * Runner policy (spec §9.3): one explicit hard gate on top of the generic
 * 1-ply evaluator — never run into a server whose already-rezzed ice
 * carries known lethal damage. "Do not run into ice it cannot break when
 * the known subroutines are lethal ... this is a hard gate, not a weight"
 * (spec). On top of the evaluator it adds a run-shaped term (`runValue`,
 * `midRunBonus`): a run's payoff lands several decisions after its click is
 * spent, out of a 1-ply lookahead's sight, and without that term the Runner
 * never ran at all (see docs/AI_STATUS.md). Everything else in the §9.3
 * sketch (trashing assets by value) is the natural result of 1-ply
 * lookahead over the actual legal actions (e.g. the pay-to-trash prompt is
 * just another scored candidate — see bot.ts), not a separate rule here.
 */

/**
 * Sums the damage from every already-rezzed ice's subroutines on a server,
 * assuming worst case (nothing gets broken) — "flatline check first,
 * always" (spec), rather than trying to prove a subroutine is specifically
 * unbreakable by the Runner's current rig. Unrezzed ice contributes
 * nothing: its subroutines are unknown, not "known... lethal" (spec's own
 * wording) — matching what a human Runner could actually reason about, and
 * reading only from the Runner's own redacted `view` (rezzed ice and its
 * counters are public information either way, but routing through `view`
 * here keeps the "never read a raw GameState field for scoring" discipline
 * uniform across the whole AI package rather than case-by-case).
 */
export function knownLethalDamage(state: GameState, serverId: ServerId): number {
  const runnerView = view(state, "runner");
  const server = runnerView.corp.servers[serverId];
  if (!server) return 0;
  let total = 0;
  for (const iceId of server.ice) {
    const card = runnerView.cards[iceId];
    if (!card?.rezzed || !card.code) continue;
    const subroutines = getCardScript(card.code)?.subroutines ?? [];
    for (const sub of subroutines) {
      if (sub.effect.kind === "netDamage" || sub.effect.kind === "meatDamage") total += sub.effect.amount;
      if (sub.effect.kind === "netDamagePerSelfAdvancementCounter") total += sub.effect.base + card.counters.advancement;
    }
  }
  return total;
}

/** What stealing an average agenda is worth to the evaluator (most agendas in this pool are worth 2 points). */
const AVERAGE_AGENDA_VALUE = 2 * WEIGHTS.agendaPointSelf;

/**
 * A rough count of the agendas one breach of a server would find, judged
 * only from what the Runner can see: an unrezzed card in a remote is the
 * likeliest (more so once advanced), HQ and R&D are a deck's worth of mostly
 * other cards, and a faceup agenda in Archives is a sure thing.
 */
function expectedAgendas(runnerView: PlayerView, serverId: ServerId): number {
  const corp = runnerView.corp;
  const server = corp.servers[serverId];
  if (!server) return 0;
  let agendas = 0;
  if (serverId === "rd" && corp.rd.length > 0) agendas += 0.2;
  if (serverId === "hq" && corp.hq.length > 0) agendas += 0.2;
  if (serverId === "archives") {
    agendas += corp.archivesFaceDown.length * 0.1;
    agendas += corp.archivesFaceUp.filter((id) => {
      const code = runnerView.cards[id]?.code;
      return code ? getCard(code as CardCode).typeCode === "agenda" : false;
    }).length;
  }
  for (const id of server.root) {
    const card = runnerView.cards[id];
    if (!card || card.rezzed) continue;
    agendas += card.counters.advancement > 0 ? 0.7 : 0.4;
  }
  return agendas;
}

/** Whether one of the Runner's installed icebreakers breaks this kind of ice. */
function hasBreakerFor(runnerView: PlayerView, iceCode: CardCode): boolean {
  const def = getCard(iceCode);
  return runnerView.runner.rig.programs.some((id) => {
    const code = runnerView.cards[id]?.code;
    const abilities = code ? (getCardScript(code as CardCode)?.breakAbilities ?? []) : [];
    return abilities.some(
      (ability) =>
        !ability.selfBreak && !ability.requiresHostedOnCurrentIce && (!ability.subtypeFilter || ability.subtypeFilter.some((t) => def.subtypes.includes(t)))
    );
  });
}

/** Whether one of the Runner's icebreakers breaks this kind of ice and the Runner has roughly the credits to get through it. */
function canProbablyBreak(runnerView: PlayerView, ice: RedactedCard): boolean {
  if (!ice.code) return false;
  const def = getCard(ice.code as CardCode);
  const strength = "strength" in def ? (def.strength ?? 0) : 0;
  return hasBreakerFor(runnerView, ice.code as CardCode) && runnerView.runner.credits >= strength + 2;
}

/**
 * Rezzed ice that is sure to end the run: nothing the Runner has breaks it,
 * it can't be broken with clicks (Brân 1.0), and one of its subroutines ends
 * the run outright or on a condition the Runner already meets (Whitespace
 * at 6 credits or less).
 */
function surelyEndsTheRun(runnerView: PlayerView, ice: RedactedCard): boolean {
  if (!ice.rezzed || !ice.code || hasBreakerFor(runnerView, ice.code as CardCode)) return false;
  const script = getCardScript(ice.code as CardCode);
  if (script?.breakAbilities?.some((ability) => ability.selfBreak)) return false;
  return (script?.subroutines ?? []).some(({ effect }) => {
    if (effect.kind === "endTheRun") return true;
    return (
      effect.kind === "ifThen" &&
      effect.then.kind === "endTheRun" &&
      effect.condition.kind === "runnerCreditsAtMost" &&
      runnerView.runner.credits <= effect.condition.amount
    );
  });
}

/** A rough chance of getting past all of a server's ice. */
function chanceToGetIn(runnerView: PlayerView, serverId: ServerId): number {
  const server = runnerView.corp.servers[serverId];
  if (!server) return 0;
  let chance = 1;
  for (const iceId of server.ice) {
    const ice = runnerView.cards[iceId];
    if (!ice) continue;
    if (surelyEndsTheRun(runnerView, ice)) return 0;
    chance *= !ice.rezzed ? 0.5 : canProbablyBreak(runnerView, ice) ? 0.85 : 0.15;
  }
  return chance;
}

/**
 * What starting a run on `serverId` is worth on top of the evaluator's view
 * of the click it spends: the agendas it might steal, times the chance of
 * getting in, less a little for a run that bounces. A server already run
 * this turn is worth much less again, since the same cards are mostly
 * still there.
 */
export function runValue(state: GameState, serverId: ServerId): number {
  const runnerView = view(state, "runner");
  let value = expectedAgendas(runnerView, serverId) * AVERAGE_AGENDA_VALUE;
  if (runnerView.runner.ranServersThisTurn.includes(serverId)) value *= serverId === "hq" ? 0.5 : 0.2;
  const chance = chanceToGetIn(runnerView, serverId);
  return chance * value - (1 - chance) * 2;
}

/** A strength boost only helps while a breaker that fits this ice is still too weak for it. */
function boostHelps(state: GameState, action: Extract<Action, { type: "pump-strength" }>): boolean {
  const status = encounterBreakers(state);
  if (!status || status.unbrokenSubroutines === 0) return false;
  const entry = status.breakers.find((b) => b.breakerId === action.breakerId);
  if (!entry || !entry.worksOnThisIce) return false;
  if (entry.strength !== null) return entry.strength < status.iceStrength;
  // A card that lowers the ice's strength instead (Leech) helps while a real breaker is short.
  return status.breakers.some((b) => b.strength !== null && b.worksOnThisIce && b.strength < status.iceStrength);
}

/**
 * During a run: a decision that keeps it alive is worth most of what the
 * run was after, and one that finishes it successfully a little more.
 * Otherwise breaking a subroutine only ever looks like lost credits next to
 * letting the run end, and jacking out ties with going in.
 */
function midRunBonus(state: GameState, action: Action, result: ApplyResult): number {
  const run = state.run;
  if (!run) return 0;
  if (result.events.some((e) => e.kind === "run-complete" && e.successful === true)) return 3;
  const after = result.state.run;
  if (!after || after.phase === "run-ends") return 0;
  if (action.type === "pump-strength" && !boostHelps(state, action)) return 0;
  const stake = 0.8 * expectedAgendas(view(state, "runner"), run.attackedServer) * AVERAGE_AGENDA_VALUE;
  // Among breaks, prefer the subroutines that matter most (Brân 1.0's end-the-runs over its install).
  return action.type === "break-subroutines" ? stake + 2 * brokenSubroutineWeight(result, action) : stake;
}

/** What the subroutines a break just broke were worth breaking: 2 for each that ends the run, 1 for any other that does something. */
function brokenSubroutineWeight(result: ApplyResult, action: Extract<Action, { type: "break-subroutines" }>): number {
  const broken = result.events.find((e) => e.kind === "subroutines-broken");
  const iceId = broken?.iceId as InstanceId | undefined;
  const code = iceId ? result.state.cards[iceId]?.code : undefined;
  const subroutines = code ? (getCardScript(code)?.subroutines ?? []) : [];
  const indices = (broken?.indices as number[] | undefined) ?? action.subroutineIndices ?? [];
  return indices.reduce((total, i) => {
    const effect = subroutines[i]?.effect;
    if (!effect || (effect.kind === "sequence" && effect.effects.length === 0)) return total;
    return total + (effect.kind === "endTheRun" ? 2 : 1);
  }, 0);
}

/**
 * How much the Runner wants to keep a card in its grip when discarding to
 * hand size: an icebreaker for a kind of ice its rig can't break yet, then
 * economy, then anything else. Every card in the grip looks the same to the
 * evaluator, so without this the discard is a coin flip.
 */
function keepPriority(runnerView: PlayerView, cardId: InstanceId): number {
  const code = runnerView.cards[cardId]?.code as CardCode | undefined;
  if (!code) return 0;
  const def = getCard(code);
  if (def.subtypes.includes("Icebreaker")) {
    const covered = runnerView.runner.rig.programs.some((id) => {
      const installed = runnerView.cards[id]?.code;
      return installed ? getCard(installed as CardCode).subtypes.some((t) => t !== "Icebreaker" && def.subtypes.includes(t)) : false;
    });
    if (!covered) return 2;
  }
  return isEconomy(code, "runner") ? 1 : 0;
}

/** The discards to hand size that throw away the least worth keeping, or all of `actions` when no such prompt is up. */
function leastValuedDiscards(runnerView: PlayerView, actions: readonly Action[]): readonly Action[] {
  if (runnerView.pendingPrompt?.kind !== "discard-to-hand-size" || runnerView.pendingPrompt.player !== "runner") return actions;
  const priority = (a: Action) => (a.type === "resolve-prompt" ? keepPriority(runnerView, a.optionId as InstanceId) : Infinity);
  const lowest = Math.min(...actions.map(priority));
  return actions.filter((a) => priority(a) === lowest);
}

/**
 * Playing an economy event (Sure Gamble, Creative Commission) turns a card
 * into credits, and the credits are what the card was for. Scored as it
 * stands it would also cost a card's worth of grip, which outweighs the
 * credits whenever the Runner is short of them, so the bot clicked for one
 * credit instead. Easy's evaluator counts only its first few grip cards, so past those there's nothing to make up.
 */
function economyPlayBonus(runnerView: PlayerView, action: Action, difficulty: Difficulty): number {
  if (action.type !== "play") return 0;
  if (difficulty === "easy" && runnerView.runner.grip.length > EASY_RUNNER_GRIP_WANTED) return 0;
  const code = runnerView.cards[action.cardId]?.code as CardCode | undefined;
  return code && isEconomy(code, "runner") ? WEIGHTS.runnerGripSafety : 0;
}

type EffectOption = { id: string; effect?: Effect };

/** Whether answering with this option carries on a Runner install: each program to trash is the trash, then the rest of the prompt, which installs the card once it fits. */
function continuesRunnerInstall(effect: Effect | undefined): boolean {
  if (effect?.kind !== "sequence") return false;
  const rest = effect.effects[1];
  return rest?.kind === "chooseCards" && rest.afterwards?.kind === "finishRunnerInstall";
}

/** The prompt a program install raises when the program doesn't fit: trash installed programs until it does (CR §8.5.6c). */
function isInstallTrashPrompt(runnerView: PlayerView): boolean {
  const prompt = runnerView.pendingPrompt;
  if (prompt?.player !== "runner" || prompt.kind !== "choose-card") return false;
  return (prompt.options as EffectOption[]).some((option) => continuesRunnerInstall(option.effect));
}

function usesMemory(runnerView: PlayerView, cardId: string): boolean {
  const code = runnerView.cards[cardId as InstanceId]?.code;
  if (!code) return false;
  const def = getCard(code as CardCode);
  return def.typeCode === "program" && (def.memoryCost ?? 0) > 0;
}

type Score = (state: GameState) => number;

/**
 * Plays out an install's trash prompt the way the bot answers it: each
 * program that frees memory is tried, down to the install, and the way of
 * making room the evaluator minds least is kept, so a spare program goes
 * before the only icebreaker for some kind of ice. `optionId` is the answer
 * to give now: null, with `value` the state's own score, when no such
 * prompt is up.
 */
function completeInstall(state: GameState, score: Score): { optionId: string | null; value: number } {
  const runnerView = view(state, "runner");
  if (!isInstallTrashPrompt(runnerView)) return { optionId: null, value: score(state) };
  const options = runnerView.pendingPrompt!.options as EffectOption[];
  const freeing = options.filter((option) => usesMemory(runnerView, option.id));
  let best: { optionId: string | null; value: number } = { optionId: null, value: -Infinity };
  for (const option of freeing.length > 0 ? freeing : options) {
    const result = apply(state, { type: "resolve-prompt", optionId: option.id });
    if (result.error) continue;
    const value = completeInstall(result.state, score).value;
    if (value > best.value) best = { optionId: option.id, value };
  }
  return best.optionId === null ? { optionId: null, value: score(state) } : best;
}

/**
 * An install that has to trash programs first stops at that prompt, before
 * the program is installed or paid for. Scored as it stands it would look
 * like a click and a lost program; this scores it as the bot finishes it.
 */
function finishedInstallBonus(action: Action, result: ApplyResult, score: Score): number {
  if (action.type !== "click-install" && action.type !== "resolve-prompt") return 0;
  const completed = completeInstall(result.state, score);
  return completed.optionId === null ? 0 : completed.value - score(result.state);
}

export function chooseRunnerAction(
  state: GameState,
  actions: readonly Action[],
  difficulty: Difficulty,
  botRng: RngState
): { action: Action; botRng: RngState } {
  const mulligan = mulliganAction(state, "runner", actions);
  if (mulligan) return { action: mulligan, botRng };
  const runnerView = view(state, "runner");
  const score: Score = (s) => evaluatorFor("runner", difficulty)(view(s, "runner"), "runner");

  if (isInstallTrashPrompt(runnerView)) {
    const { optionId } = completeInstall(state, score);
    const answer = actions.find((a) => a.type === "resolve-prompt" && a.optionId === optionId);
    if (optionId !== null && answer) return { action: answer, botRng };
  }

  // Which card a breach accesses next: R&D's or HQ's first, to see what the
  // central holds before paying to trash a root card. Scored 1-ply, the
  // lookahead would see the card each option accesses before choosing.
  if (runnerView.pendingPrompt?.kind === "access-order") {
    const deck = actions.find((a) => a.type === "resolve-prompt" && a.optionId === ACCESS_ORDER_DECK_OPTION);
    if (deck) return { action: deck, botRng };
  }

  const gripSize = runnerView.runner.grip.length;
  // With an empty grip any damage flatlines the Runner, a trap's on access included: it draws before it runs.
  const drawFirst = gripSize === 0 && runnerView.runner.stack.length > 0 && actions.some((a) => a.type === "click-draw");
  const safeActions = actions.filter((a) => {
    // A second copy of a unique card only trashes the first (CR §10.1.1), and
    // a second console replaces the one already installed (CR §10.1): the bot
    // doesn't throw away what it has to install the same thing again.
    if (a.type === "click-install") return !supersededByActivating(runnerView, a.cardId);
    if (a.type !== "run") return true;
    if (drawFirst) return false;
    const damage = knownLethalDamage(state, a.serverId);
    return damage === 0 || damage < gripSize;
  });
  const candidates = leastValuedDiscards(runnerView, safeActions.length > 0 ? safeActions : actions);
  return genericChooseAction(
    state,
    "runner",
    candidates,
    difficulty,
    botRng,
    (action, result) =>
      (action.type === "run" ? runValue(state, action.serverId) : midRunBonus(state, action, result)) +
      finishedInstallBonus(action, result, score) +
      economyPlayBonus(runnerView, action, difficulty)
  );
}
