import { asCardCode, getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import { canPayRunnerCredits, payRunnerCredits } from "../actions/costs.js";
import type { GameEvent } from "../actions/types.js";
import { resolveEffect } from "../effects/resolve.js";
import { recordPersistentTriggers } from "../effects/triggers.js";
import type { GameState } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import type { Prompt } from "../state/prompt.js";
import type { BreachState } from "../state/run.js";
import { getServer, moveCard } from "../state/zones.js";
import { nextInt } from "../util/rng.js";

const DEFAULT_ACCESS_COUNT = 1;
const CARNIVORE_CODE = asCardCode("30003");
const DOCKLANDS_PASS_CODE = asCardCode("30013");

/** Docklands Pass: "The first time each turn you breach HQ, access 1 additional card." Special-cased here like Carnivore — the only card needing an access-count bonus tied to a specific server and a once-per-turn flag. */
function docklandsPassBonus(state: GameState): { bonus: number; providerId: InstanceId | null } {
  for (const id of state.runner.rig.hardware) {
    const card = state.cards[id];
    if (card && card.code === DOCKLANDS_PASS_CODE && !card.flags.usedDocklandsPassThisTurn) {
      return { bonus: 1, providerId: id };
    }
  }
  return { bonus: 0, providerId: null };
}

/**
 * Carnivore's "Access, once per turn -> trash 2 cards from your grip:
 * trash the card you are accessing" is a genuine mid-access paid ability
 * (CR §7.2.2) — a special case here rather than a generic CardScript hook,
 * since it's the only card in this pool that needs one (see
 * docs/RULES_QUESTIONS.md). Finds an installed, not-yet-used-this-turn
 * Carnivore with enough grip cards to pay its cost.
 */
function findUsableCarnivore(state: GameState): InstanceId | null {
  if (state.runner.grip.length < 2) return null;
  for (const id of state.runner.rig.hardware) {
    const card = state.cards[id];
    if (card && card.code === CARNIVORE_CODE && !card.flags.usedCarnivoreThisTurn) return id;
  }
  return null;
}

/** CR §11.5 step 1-2: begin the breach; Archives turns every facedown card faceup first. */
export function startBreach(state: GameState, serverId: ServerId): { state: GameState; events: GameEvent[] } {
  let next = state;
  const events: GameEvent[] = [];
  const server = getServer(next, serverId);
  let deckAccessesRemaining = 0;

  if (serverId === "archives") {
    if (next.corp.archivesFaceDown.length > 0) {
      const cards = { ...next.cards };
      for (const id of next.corp.archivesFaceDown) {
        cards[id] = { ...cards[id]!, facedown: false, zone: { kind: "archives", faceup: true } };
      }
      next = {
        ...next,
        cards,
        corp: {
          ...next.corp,
          archivesFaceUp: [...next.corp.archivesFaceUp, ...next.corp.archivesFaceDown],
          archivesFaceDown: [],
        },
      };
      events.push({ kind: "archives-revealed" });
    }
  } else if (serverId === "rd") {
    const genericBonus = next.run?.accessCountModifier ?? 0;
    deckAccessesRemaining = Math.min(DEFAULT_ACCESS_COUNT + genericBonus, next.corp.rd.length);
  } else if (serverId === "hq") {
    const { bonus, providerId } = docklandsPassBonus(next);
    if (providerId) {
      next = { ...next, cards: { ...next.cards, [providerId]: { ...next.cards[providerId]!, flags: { ...next.cards[providerId]!.flags, usedDocklandsPassThisTurn: true } } } };
    }
    const genericBonus = next.run?.accessCountModifier ?? 0;
    deckAccessesRemaining = Math.min(DEFAULT_ACCESS_COUNT + bonus + genericBonus, next.corp.hq.length);
  }

  const rootQueue =
    serverId === "archives" ? [...server.root, ...next.corp.archivesFaceUp] : [...server.root];
  const breach: BreachState = { serverId, rootQueue, deckAccessesRemaining, accessedFromDeck: [] };
  next = { ...next, run: next.run ? { ...next.run, breach } : next.run };
  events.push({ kind: "breach-begins", serverId });
  return continueBreach(next, events);
}

/** The "access-order" option for the central's own cards: the next card of R&D, or a random card from HQ. Every other option is a card in the root, by instance id. */
export const ACCESS_ORDER_DECK_OPTION = "deck";

/** Whether this breach may still access a card from R&D or HQ: accesses left (CR §7.3.5's random access limit) and a card not yet accessed. */
function hasDeckCandidate(state: GameState, breach: BreachState): boolean {
  if (breach.deckAccessesRemaining <= 0) return false;
  const pile = breach.serverId === "rd" ? state.corp.rd : breach.serverId === "hq" ? state.corp.hq : [];
  return pile.some((id) => !breach.accessedFromDeck.includes(id));
}

function pickDeckCandidate(state: GameState, breach: BreachState): { state: GameState; cardId: InstanceId } | null {
  if (!hasDeckCandidate(state, breach)) return null;

  if (breach.serverId === "rd") {
    // CR §11.5: R&D is accessed from the top down. A card accessed earlier
    // in this breach that's still sitting in R&D is skipped, so the next
    // access reaches the card below it.
    const next = state.corp.rd.find((id) => !breach.accessedFromDeck.includes(id));
    return next === undefined ? null : { state, cardId: next };
  }
  if (breach.serverId === "hq") {
    // Random cards from HQ, never the same card twice in one breach.
    const hand = state.corp.hq.filter((id) => !breach.accessedFromDeck.includes(id));
    if (hand.length === 0) return null;
    const draw = nextInt(state.rng, hand.length);
    return { state: { ...state, rng: draw.state }, cardId: hand[draw.value]! };
  }
  return null;
}

/** Advances the breach, accessing candidates one at a time, until it needs a player decision or is complete. */
export function continueBreach(state: GameState, events: GameEvent[] = []): { state: GameState; events: GameEvent[] } {
  let current = state;
  const allEvents = [...events];

  for (let i = 0; i < 1000; i++) {
    const breach = current.run?.breach;
    if (!breach) return { state: current, events: allEvents };

    // CR §7.3.4: the Runner chooses which candidate to access next, asked
    // whenever more than one is left — several cards in a remote's root or in
    // Archives, or a root card beside the central's next card. With a single
    // candidate there's nothing to choose, so nothing is asked.
    const deckCandidate = hasDeckCandidate(current, breach);
    if (breach.rootQueue.length + (deckCandidate ? 1 : 0) > 1) {
      return { state: { ...current, pendingPrompt: accessOrderPrompt(breach, deckCandidate) }, events: allEvents };
    }

    const candidate = breach.rootQueue.length > 0 ? { state: current, cardId: breach.rootQueue[0]! } : pickDeckCandidate(current, breach);
    if (!candidate) {
      // Breach complete (spec §6.5 / CR §11.5 step 7).
      current = { ...current, run: current.run ? { ...current.run, breach: null } : current.run };
      allEvents.push({ kind: "breach-complete", serverId: breach.serverId });
      return { state: current, events: allEvents };
    }

    const result = accessCandidate(candidate.state, breach, candidate.cardId);
    current = result.state;
    allEvents.push(...result.events);
    if (current.pendingPrompt) return { state: current, events: allEvents };
  }
  throw new Error("continueBreach: exceeded iteration bound — likely an infinite loop");
}

/** Takes `cardId` off the breach's candidates, then accesses it. */
function accessCandidate(state: GameState, breach: BreachState, cardId: InstanceId): { state: GameState; events: GameEvent[] } {
  const nextBreach: BreachState = breach.rootQueue.includes(cardId)
    ? { ...breach, rootQueue: breach.rootQueue.filter((id) => id !== cardId) }
    : {
        ...breach,
        deckAccessesRemaining: breach.deckAccessesRemaining - 1,
        accessedFromDeck: [...breach.accessedFromDeck, cardId],
      };
  return accessCard({ ...state, run: state.run ? { ...state.run, breach: nextBreach } : state.run }, cardId);
}

/**
 * "Choose the next card to access": each card still to be accessed where the
 * run is — the cards in the root, or the pile itself in Archives — and the
 * central's next card while one is left. In Archives every card is faceup by
 * now (`startBreach`), so the UI names them; elsewhere a root card may be
 * unrezzed, and the label says no more than where it sits.
 */
function accessOrderPrompt(breach: BreachState, deckCandidate: boolean): Prompt {
  const rootLabel = breach.serverId === "archives" ? "Access a card in Archives" : "Access a card in the root";
  return {
    player: "runner",
    kind: "access-order",
    options: [
      ...breach.rootQueue.map((id) => ({ id, label: rootLabel })),
      ...(deckCandidate
        ? [{ id: ACCESS_ORDER_DECK_OPTION, label: breach.serverId === "rd" ? "Access the top card of R&D" : "Access a random card from HQ" }]
        : []),
    ],
    min: 1,
    max: 1,
    source: null,
    text: "Choose the next card to access",
  };
}

/** The Runner's answer to an "access-order" prompt: access that root card, or the central's next card, then carry on with the breach. */
export function resolveAccessOrder(state: GameState, optionId: string): { state: GameState; events: GameEvent[] } {
  const next: GameState = { ...state, pendingPrompt: null };
  const breach = next.run?.breach;
  if (!breach) return { state: next, events: [] };
  const candidate = optionId === ACCESS_ORDER_DECK_OPTION ? pickDeckCandidate(next, breach) : { state: next, cardId: optionId as InstanceId };
  if (!candidate) return continueBreach(next);
  const result = accessCandidate(candidate.state, breach, candidate.cardId);
  return result.state.pendingPrompt ? result : continueBreach(result.state, result.events);
}

/** CR §11.6: reveal (incl. any "when accessed" trap effect), an optional mid-access ability (the basic trash ability), then a mandatory steal if it's an agenda. */
function accessCard(state: GameState, cardId: InstanceId): { state: GameState; events: GameEvent[] } {
  const card = state.cards[cardId];
  if (!card) return { state, events: [] };
  const def = getCard(card.code);
  // The card's identity rides on the event. Accessing reveals it to the
  // Runner, but once access ends it can land back somewhere `view()` hides
  // from the Runner (top of R&D, HQ), and then nothing left in the Runner's
  // view says what they saw. It tells the Corp nothing its own view doesn't
  // already show.
  const zone = card.zone;
  const serverId = zone.kind === "server-root" || zone.kind === "server-ice" ? zone.serverId : ["hq", "rd", "archives"].includes(zone.kind) ? zone.kind : null;
  const events: GameEvent[] = [{ kind: "accessed", cardId, code: card.code, ...(serverId ? { serverId } : {}) }];
  const withCount = state.run ? { ...state, run: { ...state.run, accessCount: state.run.accessCount + 1 } } : state;

  // Traps fire on access regardless of rez/facedown status — accessing
  // reveals the card either way (spec §7.3's example is Urtica Cipher).
  // Some only fire "while it is installed", not from HQ, R&D or Archives.
  const script = getCardScript(card.code);
  const onAccess = script?.onAccess;
  if (onAccess && (!script.onAccessOnlyWhileInstalled || card.zone.kind === "server-root")) {
    const result = resolveEffect(withCount, onAccess, { selfId: cardId });
    events.push(...result.events);
    const next = result.state;
    if (next.winner !== null || next.run === null || next.run.phase === "run-ends") {
      return { state: next, events };
    }
    return accessCardEffects(next, cardId, def, events);
  }

  return accessCardEffects(withCount, cardId, def, events);
}

function accessCardEffects(
  state: GameState,
  cardId: InstanceId,
  def: ReturnType<typeof getCard>,
  events: GameEvent[]
): { state: GameState; events: GameEvent[] } {
  if (def.typeCode === "agenda") {
    // CR §7.2.3: the Runner MUST steal an accessed agenda — not optional —
    // unless something (e.g. Ansel 1.0) is currently preventing it, in
    // which case the agenda is simply left where it is.
    if (state.run?.cannotStealOrTrashThisRun) {
      // Accessing revealed it; the code keeps its name in the log once it's hidden again.
      events.push({ kind: "steal-prevented", cardId, code: state.cards[cardId]?.code });
      return { state, events };
    }
    let next = moveCard(state, cardId, { kind: "runner-score" });
    next = { ...next, runner: { ...next.runner, agendaPoints: next.runner.agendaPoints + def.agendaPoints } };
    if (next.run) next = { ...next, run: { ...next.run, stoleAgendaDuringRun: true } };
    events.push({ kind: "stolen", cardId, agendaPoints: def.agendaPoints });
    return { state: next, events };
  }

  const trashCost = "trashCost" in def ? def.trashCost : null;
  const options: string[] = [];
  // A card already in Archives has nowhere further to be trashed to.
  const alreadyTrashed = state.cards[cardId]?.zone.kind === "archives";
  const trashAllowed = !state.run?.cannotStealOrTrashThisRun && !alreadyTrashed;
  // CR 7.2.5: the basic trash ability requires actually being able to pay
  // the full cost — offering it unconditionally let a Runner short on
  // credits choose "trash" anyway and go negative (`resolveAccessTrashDecision`
  // deducts the cost with no affordability check of its own, matching every
  // other paid action in this codebase: the gate belongs on the option, not
  // the resolver).
  if (trashAllowed && trashCost !== null && trashCost !== undefined && canPayRunnerCredits(state, trashCost)) options.push("trash");
  if (trashAllowed && findUsableCarnivore(state)) options.push("trash-via-carnivore");
  if (options.length > 0) {
    options.push("skip");
    const prompt: Prompt = {
      player: "runner",
      kind: "access-trash-decision",
      options,
      min: 1,
      max: 1,
      source: cardId,
    };
    return { state: { ...state, pendingPrompt: prompt }, events };
  }

  return { state, events };
}

const CARNIVORE_GRIP_COST = 2;

/**
 * Carnivore's cost, "trash 2 cards from your grip", paid a card at a time
 * through a "carnivore-grip-cost" prompt (its `max` is how many are still
 * owed). The Runner picks which, unless the grip holds exactly what's owed.
 * Once it's paid, the accessed card is trashed and the breach carries on.
 */
function payCarnivoreGripCost(
  state: GameState,
  accessedId: InstanceId,
  owed: number,
  events: GameEvent[]
): { state: GameState; events: GameEvent[] } {
  let next = state;
  if (owed > 0 && next.runner.grip.length > owed) {
    const prompt: Prompt = {
      player: "runner",
      kind: "carnivore-grip-cost",
      options: [...next.runner.grip],
      min: 1,
      max: owed,
      source: accessedId,
      text: `Carnivore: choose a card from your grip to trash (${owed} left)`,
    };
    return { state: { ...next, pendingPrompt: prompt }, events };
  }
  for (const gripCardId of next.runner.grip.slice(0, owed)) {
    next = moveCard(next, gripCardId, { kind: "heap" });
    events.push({ kind: "trashed", side: "runner", cardId: gripCardId, by: "runner" });
  }
  next = moveCard(next, accessedId, { kind: "archives", faceup: true });
  next = recordPersistentTriggers(next, accessedId, "corp");
  events.push({ kind: "trashed", side: "corp", cardId: accessedId, by: "runner", whileAccessing: true });
  return continueBreach(next, events);
}

/** One grip card chosen toward Carnivore's cost (the "carnivore-grip-cost" prompt). */
export function resolveCarnivoreGripCost(state: GameState, gripCardId: InstanceId): { state: GameState; events: GameEvent[] } {
  const prompt = state.pendingPrompt!;
  const next = moveCard({ ...state, pendingPrompt: null }, gripCardId, { kind: "heap" });
  const events: GameEvent[] = [{ kind: "trashed", side: "runner", cardId: gripCardId, by: "runner" }];
  return payCarnivoreGripCost(next, prompt.source as InstanceId, prompt.max - 1, events);
}

export function resolveAccessTrashDecision(
  state: GameState,
  cardId: InstanceId,
  optionId: string
): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  let next: GameState = { ...state, pendingPrompt: null };
  // `whileAccessing` tells "you trash a card you are accessing" (René
  // "Loup" Arcemont) apart from the Runner trashing their own cards.
  if (optionId === "trash") {
    const card = next.cards[cardId]!;
    const def = getCard(card.code);
    const trashCost = "trashCost" in def ? (def.trashCost ?? 0) : 0;
    next = payRunnerCredits(next, trashCost);
    next = moveCard(next, cardId, { kind: "archives", faceup: true });
    next = recordPersistentTriggers(next, cardId, "corp");
    events.push({ kind: "trashed", side: "corp", cardId, by: "runner", whileAccessing: true });
  } else if (optionId === "trash-via-carnivore") {
    const carnivoreId = findUsableCarnivore(next)!;
    next = { ...next, cards: { ...next.cards, [carnivoreId]: { ...next.cards[carnivoreId]!, flags: { ...next.cards[carnivoreId]!.flags, usedCarnivoreThisTurn: true } } } };
    return payCarnivoreGripCost(next, cardId, CARNIVORE_GRIP_COST, events);
  }
  return continueBreach(next, events);
}
