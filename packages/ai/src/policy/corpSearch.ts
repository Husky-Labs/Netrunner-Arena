import { asCardCode, getCard, type CardCode } from "@netrunner/data";
import {
  activeUniqueCopy,
  apply,
  decidingSide,
  getCardScript,
  GAME_STATE_VERSION,
  legalActions,
  moveCard,
  RUNNER_CLICKS_PER_TURN,
  seedRng,
  view,
  type Action,
  type CardInstance,
  type GameState,
  type InstanceId,
  type PlayerView,
  type ServerId,
} from "@netrunner/engine";
import { WEIGHTS } from "../eval.js";
import { chooseRunnerAction, knownLethalDamage } from "./runner.js";

/**
 * Shallow search for the Corp (spec §9.1): before committing an install,
 * advance or score, look at the Runner's likely reply — one run on each
 * server — and charge the agendas the Corp knows that run would find.
 *
 * The search never plays on the real GameState. It plays on a belief state
 * built from the Corp's own view: the Runner's hidden cards (grip, stack,
 * set-aside) become stand-ins and the game's RNG a fixed seed, so what the
 * Runner really holds can't change the answer. The simulated Runner is the
 * Runner policy reading its own view of that belief state, with its visible
 * rig and credits; the simulated Corp rezzes whatever it can afford.
 */

/** What a hidden Runner card becomes in the belief state. The simulated Runner only runs, so a card in hand does nothing. */
const STAND_IN: CardCode = asCardCode("30030"); // Sure Gamble
/** A run that hasn't finished after this many decisions counts as kept out. */
const MAX_RUN_DECISIONS = 60;
const AGENDA_STEAL_VALUE = -WEIGHTS.agendaPointOpponent;

/** The game as the Corp knows it: its view, with the cards it can't see replaced by stand-ins. */
export function corpBeliefState(corpView: PlayerView): GameState {
  const cards: Record<InstanceId, CardInstance> = {};
  let nextInstanceSeq = 0;
  for (const card of Object.values(corpView.cards)) {
    cards[card.id] = { ...card, code: card.code ?? STAND_IN, flags: {} };
    // A card in the Runner's grip or stack is named by its slot (`grip-0`), not an `i<n>` instance id.
    const seq = /^i(\d+)$/.exec(card.id);
    if (seq) nextInstanceSeq = Math.max(nextInstanceSeq, Number(seq[1]) + 1);
  }
  return {
    version: GAME_STATE_VERSION,
    rng: seedRng(1),
    nextInstanceSeq,
    turn: corpView.turn,
    corp: corpView.corp,
    runner: corpView.runner,
    cards,
    run: corpView.run,
    pendingPrompt: corpView.pendingPrompt,
    pendingTriggers: [],
    winner: corpView.winner,
  };
}

/** The belief state moved to the start of the Runner's next action phase (turn-begin triggers aren't modeled). */
function runnerTurn(belief: GameState): GameState {
  return {
    ...belief,
    turn: { activePlayer: "runner", turnNumber: belief.turn.turnNumber + 1, phase: "runner-action" },
    corp: { ...belief.corp, clicks: 0 },
    runner: { ...belief.runner, clicks: RUNNER_CLICKS_PER_TURN, ranServersThisTurn: [], madeSuccessfulRunThisTurn: false },
    run: null,
    pendingPrompt: null,
  };
}

/**
 * The Corp's rez as the Runner approaches: the approached ice whenever it
 * can pay, or an upgrade that acts on the approach (Manegarm Skunkworks,
 * Anoetic Void). To a 1-ply evaluator either rez is only spent credits
 * (and rezzing weak ice even reads as a less safe remote); what it buys,
 * subroutines and triggers, fires after the decision. The search's
 * simulated Corp plays the same rule, so the search models how it plays.
 */
export function rezOnApproach(state: GameState, actions: readonly Action[], ice = true): Action | null {
  const phase = state.run?.phase;
  if (phase !== "approach-ice" && phase !== "approach-server") return null;
  return (
    actions.find((a) => {
      if (a.type !== "rez") return false;
      const card = state.cards[a.cardId]!;
      // Rezzing a second copy of a unique card only trashes the first (CR §10.1.1).
      if (getCard(card.code).uniqueness && activeUniqueCopy(view(state, "corp"), a.cardId)) return false;
      if (card.zone.kind === "server-ice") return ice;
      return (getCardScript(card.code)?.triggers ?? []).some((t) => t.window === "approached-server");
    }) ?? null
  );
}

/** The simulated Corp during a run: `rezOnApproach`, otherwise no rez, or the first choice a prompt offers. */
function corpRunChoice(state: GameState, actions: readonly Action[]): Action {
  return rezOnApproach(state, actions) ?? actions.find((a) => a.type === "no-rez") ?? actions[0]!;
}

/** Whether the Runner, starting its turn from `runnerTurnState`, would get into `serverId` on one run. */
function runnerGetsIn(runnerTurnState: GameState, serverId: ServerId): boolean {
  if (knownLethalDamage(runnerTurnState, serverId) >= runnerTurnState.runner.grip.length) return false;
  let result = apply(runnerTurnState, { type: "run", serverId });
  let botRng = seedRng(1);
  for (let i = 0; i < MAX_RUN_DECISIONS; i++) {
    if (result.error) return false;
    const done = result.events.find((e) => e.kind === "run-complete");
    if (done) return done.successful === true;
    const state = result.state;
    if (state.winner !== null) return state.winner === "runner";
    if (!state.run) return false;
    if (state.run.successful || state.run.phase === "success") return true;
    const side = decidingSide(state);
    const actions = legalActions(state, side);
    if (actions.length === 0) return false;
    let action: Action;
    if (side === "corp") {
      action = corpRunChoice(state, actions);
    } else {
      const choice = chooseRunnerAction(state, actions, "normal", botRng);
      action = choice.action;
      botRng = choice.botRng;
    }
    result = apply(state, action);
  }
  return false;
}

/** Whether the Corp can still score this agenda before the Runner's turn: enough clicks and credits left to finish advancing it (scoring is free, in the window after the last click too). */
function scorableThisTurn(corpView: PlayerView, card: { counters: { advancement: number } }, advancementCost: number): boolean {
  const needed = Math.max(0, advancementCost - card.counters.advancement);
  return corpView.corp.clicks >= needed && corpView.corp.credits >= needed;
}

/** What the agendas among `ids` are worth to the Corp: their points to the Runner, and the advancement already on them. */
function agendaValue(corpView: PlayerView, ids: readonly InstanceId[], installed: boolean): number {
  let value = 0;
  for (const id of ids) {
    const card = corpView.cards[id];
    const def = card?.code ? getCard(card.code) : null;
    if (!card || def?.typeCode !== "agenda") continue;
    if (installed && scorableThisTurn(corpView, card, def.advancementCost)) continue;
    value += def.agendaPoints * AGENDA_STEAL_VALUE + card.counters.advancement * WEIGHTS.corpAdvancement;
  }
  return value;
}

/**
 * What one successful run on `serverId` would cost the Corp, from what it
 * knows: every agenda in a remote; one random card of HQ; the top of R&D,
 * judged by how many agendas are left in it, not by its order (a Corp
 * doesn't know that); everything in Archives.
 */
function breachLoss(corpView: PlayerView, serverId: ServerId): number {
  const corp = corpView.corp;
  const server = corp.servers[serverId];
  if (!server) return 0;
  switch (serverId) {
    case "hq":
      return corp.hq.length > 0 ? agendaValue(corpView, corp.hq, false) / corp.hq.length : 0;
    case "rd":
      return corp.rd.length > 0 ? agendaValue(corpView, corp.rd, false) / corp.rd.length : 0;
    case "archives":
      return agendaValue(corpView, [...corp.archivesFaceUp, ...corp.archivesFaceDown], false);
    default:
      return agendaValue(corpView, server.root, true);
  }
}

export type ReplyCache = Map<string, boolean>;

/** What a simulated run depends on among one decision's candidates, which differ by a single Corp action: the server's cards, both credit pools and the Runner's rig. */
function runKey(corpView: PlayerView, serverId: ServerId): string {
  const server = corpView.corp.servers[serverId]!;
  const cards = [...server.ice, ...server.root].map((id) => `${id}${corpView.cards[id]?.rezzed ? "+" : ""}`);
  const rig = corpView.runner.rig;
  return [serverId, cards.join(","), corpView.corp.credits, corpView.runner.credits, rig.programs.length, rig.hardware.length, rig.resources.length].join("|");
}

/**
 * The Runner's likely reply to `state`: what the Corp stands to lose if the
 * Runner runs each server once next turn. Only servers holding something to
 * lose are simulated. `cache` shares simulated runs across one decision's
 * candidates.
 */
export function runnerReplyLoss(state: GameState, cache: ReplyCache = new Map()): number {
  const corpView = view(state, "corp");
  let runnerTurnState: GameState | null = null;
  const getsIn = (serverId: ServerId, homeFor: InstanceId | null): boolean => {
    const key = `${runKey(corpView, serverId)}|${homeFor ?? ""}`;
    let result = cache.get(key);
    if (result === undefined) {
      runnerTurnState ??= runnerTurn(corpBeliefState(corpView));
      const from = homeFor ? moveCard(runnerTurnState, homeFor, { kind: "server-root", serverId }) : runnerTurnState;
      result = runnerGetsIn(from, serverId);
      cache.set(key, result);
    }
    return result;
  };

  let total = 0;
  for (const serverId of Object.keys(corpView.corp.servers) as ServerId[]) {
    const loss = breachLoss(corpView, serverId);
    if (loss > 0 && getsIn(serverId, null)) total += loss;
  }
  return total - safeHomeCredit(corpView, getsIn);
}

/**
 * One Corp install past the reply: the best agenda waiting in HQ could go
 * next into an iced remote with no agenda in it. If the Runner wouldn't get
 * in with that agenda sitting there, the agenda's share of what an HQ run
 * takes is as good as saved. Without this, ice on an empty remote is worth
 * no more than ice anywhere else, and the Corp holds its agendas in HQ.
 */
function safeHomeCredit(corpView: PlayerView, getsIn: (serverId: ServerId, homeFor: InstanceId) => boolean): number {
  const corp = corpView.corp;
  let best: { id: InstanceId; value: number } | null = null;
  for (const id of corp.hq) {
    const value = agendaValue(corpView, [id], false);
    if (value > (best?.value ?? 0)) best = { id, value };
  }
  if (!best) return 0;
  for (const serverId of Object.keys(corp.servers) as ServerId[]) {
    const server = corp.servers[serverId]!;
    if (server.kind !== "remote" || server.ice.length === 0 || agendaValue(corpView, server.root, false) > 0) continue;
    if (!getsIn(serverId, best.id)) return best.value / corp.hq.length;
  }
  return 0;
}
