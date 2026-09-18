import type { Difficulty } from "@netrunner/ai";
import { getCard, type CardCode } from "@netrunner/data";
import {
  AGENDA_POINTS_TO_WIN,
  eventField,
  getCardScript,
  ownerOfZone,
  type GameState,
  type InstanceId,
  type PlayerView,
  type ServerId,
  type Side,
} from "@netrunner/engine";
import type { IdentityChoice } from "./deck";
import { abilityOf, placeOf, serverLabel } from "./labels";
import type { LogEvent } from "./logEvent";

// What happened, in words: the History log and toasts (`describeEvent`), the AI's turn recap, and how the game was won.

function who(view: PlayerView, side: unknown): string {
  if (side === view.viewer) return "You";
  return side === "corp" ? "The Corp" : side === "runner" ? "The Runner" : "A player";
}

function whose(view: PlayerView, side: unknown): string {
  if (side === view.viewer) return "Your";
  return side === "corp" ? "The Corp's" : side === "runner" ? "The Runner's" : "A player's";
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function wasOrWere(count: number): string {
  return count === 1 ? "was" : "were";
}

/** "A", "A and B", "A, B and C". */
export function listLabel(items: readonly string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Card text quoted inside a sentence, its own full stop dropped: `"Do 1 net damage"`. */
function quote(text: string): string {
  return `"${text.replace(/\.$/, "")}"`;
}

function numberField(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

/**
 * A card's name as the viewer's own redacted view shows it now or, when that
 * view hides it, from `code`: the identity an event carries for a card both
 * players saw at the time (accessed, revealed, derezzed) that has since gone
 * back into hiding. Otherwise `hidden`.
 */
function eventCardName(view: PlayerView, id: unknown, code: unknown, hidden = "a card"): string {
  const seen = typeof id === "string" ? view.cards[id as InstanceId]?.code : null;
  const known = seen ?? (typeof code === "string" ? code : null);
  return known ? getCard(known as CardCode).title : hidden;
}

/**
 * A card that went somewhere its owner's opponent can't see (drawn, put in HQ
 * or R&D, discarded facedown) is named for its owner only. The opponent's view
 * names it again once it resurfaces (installed and rezzed, say), and then the
 * line would give away which draw it was.
 */
function ownCardName(view: PlayerView, id: unknown, owner: Side, hidden = "a card"): string {
  return view.viewer === owner ? eventCardName(view, id, null, hidden) : hidden;
}

/** " (Pantograph)": the card behind an event that names its source. */
function sourceSuffix(view: PlayerView, event: LogEvent): string {
  const source = eventCardName(view, eventField(event, "sourceId"), eventField(event, "sourceCode"), "");
  return source ? ` (${source})` : "";
}

function pointsSuffix(points: unknown): string {
  return typeof points === "number" ? ` (${plural(points, "agenda point")})` : "";
}

function subroutineText(view: PlayerView, iceId: unknown, index: number): string | null {
  const code = typeof iceId === "string" ? view.cards[iceId as InstanceId]?.code : null;
  return (code && getCardScript(code as CardCode)?.subroutines?.[index]?.text) || null;
}

function upOrDown(amount: number): string {
  return `went ${amount > 0 ? "up" : "down"} by ${Math.abs(amount)}`;
}

/** Every card instance one GameEvent is "about" — for highlighting whatever just changed, not just describing it in the log. */
export function eventCardIds(event: LogEvent): InstanceId[] {
  const single = eventField(event, "cardId") ?? eventField(event, "targetId") ?? eventField(event, "iceId") ?? eventField(event, "breakerId");
  const many = eventField(event, "cardIds");
  const ids = [single, ...(Array.isArray(many) ? many : [])];
  return ids.filter((id): id is InstanceId => typeof id === "string");
}

/**
 * One GameEvent as a sentence for the log and the toasts: who did what, to
 * which card, with amounts ("The Runner accessed Hedge Fund in HQ."). The
 * viewer's own side is "You" ("You encountered Palisade.").
 * Null for events not worth a line: bookkeeping another line already covers
 * (the breach, the run ending, the cards damage trashed), zero amounts, and a
 * "Done" answer that picked nothing.
 *
 * Card names come from `view`, the viewer's redacted view as it is now, so a
 * card hidden from the viewer reads "a card"; see `eventCardName` and
 * `ownCardName` for the two exceptions. Every kind of event has a case, so
 * adding one to the engine's `GameEvent` fails lint until it gets a sentence.
 */
export function describeEvent(view: PlayerView, event: LogEvent): string | null {
  const amount = numberField(eventField(event, "amount"));
  const serverId = eventField(event, "serverId");
  const server = typeof serverId === "string" ? serverLabel(serverId as ServerId) : null;
  const cardField = eventField(event, "cardId");
  const card = (hidden = "a card") => eventCardName(view, cardField, eventField(event, "code"), hidden);
  const cardId = typeof cardField === "string" ? (cardField as InstanceId) : null;

  switch (event.kind) {
    case "breach-begins":
    case "breach-complete":
    case "run-ends": // "run-complete" follows with how it went
    case "corp-discard-ends":
    case "damage-trashed": // the "damage" event that follows lists them
      return null;

    case "turn-begins":
      return `${whose(view, event.side)} turn begins.`;
    case "clicked-credit":
      return `${who(view, event.side)} spent a click to gain 1 credit.`;
    case "clicked-draw":
      return `${who(view, event.side)} spent a click to draw a card.`;
    case "corp-drew":
      return `${who(view, "corp")} drew ${ownCardName(view, event.cardId, "corp")}.`;
    case "runner-drew":
      return `${who(view, "runner")} drew ${ownCardName(view, event.cardId, "runner")}.`;
    case "corp-decked-out":
      return `${who(view, "corp")} had to draw from an empty R&D.`;
    case "discard-required":
      return `${who(view, event.side)} must discard ${plural(numberField(event.excess) ?? 1, "card")} down to maximum hand size.`;
    case "discarded":
      // The Corp discards facedown into Archives; the Runner's heap is faceup.
      return `${who(view, event.side)} discarded ${event.side === "corp" ? ownCardName(view, event.cardId, "corp") : card()}.`;
    case "played":
      return `${who(view, event.side)} played ${card()}.`;

    case "installed": {
      if (event.side === "corp") {
        const code = cardId ? view.cards[cardId]?.code : null;
        const isIce = code ? getCard(code as CardCode).typeCode === "ice" : cardId ? view.cards[cardId]?.zone.kind === "server-ice" : false;
        const where = server ? ` ${isIce ? "protecting" : "in"} ${server}` : "";
        return `${who(view, "corp")} installed ${card(isIce ? "a piece of ice" : "a card")}${where}.`;
      }
      const hostId = cardId ? view.cards[cardId]?.hostedOn : null;
      return `${who(view, "runner")} installed ${card()}${hostId ? ` on ${eventCardName(view, hostId, null, "a piece of ice")}` : ""}.`;
    }
    case "rezzed":
      return `${who(view, "corp")} rezzed ${card()}.`;
    case "derezzed": {
      const source = eventCardName(view, event.sourceId, null, "");
      return source ? `${source} derezzed ${card("a piece of ice")}.` : `${card("A piece of ice")} was derezzed.`;
    }
    case "advanced": {
      const place = cardId ? placeOf(view, cardId) : null;
      return `${who(view, "corp")} advanced ${card()}${place ? ` in ${place}` : ""}.`;
    }
    case "scored":
      return `${who(view, "corp")} scored ${card()}${pointsSuffix(event.agendaPoints)}.`;
    case "scoring-locked":
      return `${who(view, "corp")} can't score agendas for the rest of this turn.`;
    case "purged":
      return `${who(view, "corp")} purged virus counters.`;
    case "ice-swapped": {
      const [first, second] = Array.isArray(event.cardIds) ? event.cardIds : [];
      return `${eventCardName(view, first, null, "A piece of ice")} and ${eventCardName(view, second, null, "a piece of ice")} swapped places.`;
    }
    case "used-ability": {
      const zone = cardId ? view.cards[cardId]?.zone : undefined;
      const ability = cardId && typeof event.abilityIndex === "number" ? abilityOf(view, cardId, event.abilityIndex) : undefined;
      return `${zone ? who(view, ownerOfZone(zone)) : "A player"} used ${card()}${ability?.text ? `: ${quote(ability.text)}` : ""}.`;
    }
    case "chose": {
      if (event.label === "Done") return null;
      const source = eventCardName(view, event.cardId, null, "");
      return `${who(view, event.side)} chose ${quote(String(event.label))}${source ? ` (${source})` : ""}.`;
    }

    case "run-initiated":
      return `${who(view, "runner")} started a run on ${server ?? "a server"}.`;
    case "encountered":
      return `${who(view, "runner")} encountered ${eventCardName(view, event.iceId, null, "a piece of ice")}.`;
    case "declined-rez":
      return `${who(view, "corp")} didn't rez ${eventCardName(view, event.iceId, null, "the ice")}.`;
    case "subroutine-resolved": {
      const index = numberField(event.index) ?? 0;
      const text = subroutineText(view, event.iceId, index);
      const ice = eventCardName(view, event.iceId, null, "The ice");
      return text ? `${ice} fired ${quote(text)}.` : `${ice} fired subroutine ${index + 1}.`;
    }
    case "subroutines-broken": {
      const indices = Array.isArray(event.indices) ? event.indices.filter((i): i is number => typeof i === "number") : [];
      const subs = indices.map((i) => {
        const text = subroutineText(view, event.iceId, i);
        return text ? quote(text) : `subroutine ${i + 1}`;
      });
      const ice = eventCardName(view, event.iceId, null, "the ice");
      return `${eventCardName(view, event.breakerId, null, who(view, "runner"))} broke ${subs.length > 0 ? listLabel(subs) : "nothing"} on ${ice}.`;
    }
    case "strength-pumped": {
      if (!amount) return null;
      const change = `${amount > 0 ? "+" : "−"}${Math.abs(amount)} strength`;
      const breaker = event.breakerId !== event.targetId ? eventCardName(view, event.breakerId, null, "") : "";
      return breaker
        ? `${breaker} gave ${eventCardName(view, event.targetId, null, "the ice")} ${change}.`
        : `${eventCardName(view, event.targetId, null, "A card")} got ${change}.`;
    }
    case "passed-ice":
      return `${who(view, "runner")} passed ${eventCardName(view, event.iceId, null, "a piece of ice")}.`;
    case "approached-server":
      return `${who(view, "runner")} approached ${server ?? "the server"}.`;
    case "jacked-out":
      return `${who(view, "runner")} jacked out.`;
    case "archives-revealed":
      return "The facedown cards in Archives were turned faceup.";
    case "accessed":
      return `${who(view, "runner")} accessed ${card()}${server ? ` in ${server}` : ""}.`;
    case "stolen":
      return `${who(view, "runner")} stole ${card()}${pointsSuffix(event.agendaPoints)}.`;
    case "steal-prevented":
      return `${who(view, "runner")} couldn't steal ${card()}.`;
    case "trashed":
      if (event.unique) return `${card("A card")} was trashed: only one copy of a unique card can be active.`;
      // `side` is whose card it was; `by` is who trashed it.
      return `${who(view, typeof event.by === "string" ? event.by : event.side)} trashed ${card()}.`;
    case "run-complete": {
      const run = server ? `The run on ${server}` : "The run";
      if (event.successful !== true) return `${run} was unsuccessful.`;
      const count = numberField(event.accessCount) ?? 0;
      const accessed = count === 0 ? "accessed nothing" : `accessed ${plural(count, "card")}`;
      return `${run} was successful: ${view.viewer === "runner" ? "you" : "the Runner"} ${accessed}${event.stoleAgenda === true ? " and stole an agenda" : ""}.`;
    }

    case "damage": {
      const type = event.damageType === "meat" ? "meat" : "net";
      const source = eventCardName(view, event.sourceId, event.sourceCode, "");
      const dealt = source ? `${source} did ${amount ?? 0} ${type} damage` : `${who(view, "runner")} took ${amount ?? 0} ${type} damage`;
      const trashed = (Array.isArray(event.cardIds) ? event.cardIds : []).map((id) => eventCardName(view, id, null));
      return trashed.length > 0
        ? `${dealt}; ${view.viewer === "runner" ? "you" : "the Runner"} trashed ${listLabel(trashed)}.`
        : `${dealt}, with no cards in the grip to trash.`;
    }
    case "flatlined":
      return `${who(view, "runner")} flatlined.`;
    case "hand-kept":
      return `${who(view, event.side)} kept ${event.side === view.viewer ? "your" : "their"} opening hand.`;
    case "mulligan-taken":
      return `${who(view, event.side)} took a mulligan and drew a new opening hand.`;

    case "gained-credits":
      return amount ? `${who(view, event.side)} gained ${plural(amount, "credit")}.` : null;
    case "lost-credits":
      return amount ? `${who(view, event.side)} lost ${plural(amount, "credit")}.` : null;
    case "paid-credits":
      return amount ? `${who(view, event.side)} paid ${plural(amount, "credit")}.` : null;
    case "credits-loaded":
      return amount ? `${plural(amount, "credit")} ${wasOrWere(amount)} placed on ${card()}.` : null;
    case "credits-taken":
      return amount ? `${who(view, event.side)} took ${plural(amount, "credit")} from ${card()}.` : null;
    case "gained-clicks":
      return amount ? `${who(view, event.side)} gained ${plural(amount, "click")}.` : null;
    case "lost-clicks":
      return amount ? `${who(view, event.side)} lost ${plural(amount, "click")}.` : null;
    case "tagged":
      return amount ? `${who(view, "runner")} took ${plural(amount, "tag")}.` : null;
    case "tag-removed": {
      const removed = amount ?? 1; // the basic action's event carries no amount
      return removed ? `${who(view, "runner")} removed ${plural(removed, "tag")}.` : null;
    }
    case "virus-counter-added":
      return amount ? `${plural(amount, "virus counter")} ${wasOrWere(amount)} placed on ${card()}.` : null;
    case "max-hand-size-modified":
      return amount ? `${whose(view, event.side)} maximum hand size ${upOrDown(amount)}${sourceSuffix(view, event)}.` : null;
    case "max-mu-modified":
      return amount ? `${whose(view, "runner")} memory ${upOrDown(amount)}${sourceSuffix(view, event)}.` : null;

    case "moved-to-hq":
      return `${ownCardName(view, event.cardId, "corp", "A card")} was moved to HQ.`;
    case "moved-to-rd":
      return `${ownCardName(view, event.cardId, "corp", "A card")} was moved to R&D.`;
    case "rd-shuffled":
      return "R&D was shuffled.";
    case "revealed":
      return `${card("A card")} was revealed.`;
    case "added-to-grip":
      return `${who(view, "runner")} added ${ownCardName(view, event.cardId, "runner")} to ${view.viewer === "runner" ? "your" : "the"} grip.`;
  }
}

/** What a turn recap lists a line for, in `describeEvent`'s words. Credits and draws are totalled instead, and a run's inner steps are left to its result. */
const RECAP_EVENT_KINDS: ReadonlySet<string> = new Set([
  "played",
  "installed",
  "rezzed",
  "derezzed",
  "advanced",
  "scored",
  "purged",
  "used-ability",
  "trashed",
  "run-complete",
  "stolen",
  "damage",
  "flatlined",
  "tagged",
  "tag-removed",
  "discarded",
]);

/** The most lines a turn recap shows; the rest are counted, and History has them all. */
export const TURN_RECAP_MAX_LINES = 6;

export interface TurnRecapText {
  lines: string[];
  /** Lines left out past `TURN_RECAP_MAX_LINES`. */
  more: number;
  /** The cards those lines are about, to highlight on the table. */
  cardIds: InstanceId[];
}

/**
 * What `side` did over one of its turns, from that turn's events, for the
 * recap shown when the turn ends: its installs, rezzes, advances, scores,
 * runs and the like as `describeEvent` words them, with a repeat counted
 * ("… (×2)"), then its credits against `creditsBefore`, what it had as the
 * turn began, and the cards it drew. Events the other side did (a rez during
 * the Runner's run) are left out.
 */
export function turnRecapText(view: PlayerView, side: Side, events: readonly LogEvent[], creditsBefore: number): TurnRecapText {
  const counts = new Map<string, number>();
  const cardIds = new Set<InstanceId>();
  let drew = 0;
  for (const event of events) {
    const by = eventField(event, "by");
    const eventSide = eventField(event, "side");
    const actor = typeof by === "string" ? by : typeof eventSide === "string" && event.kind !== "trashed" ? eventSide : side;
    if (event.kind === (side === "corp" ? "corp-drew" : "runner-drew")) drew += 1;
    if (actor !== side || !RECAP_EVENT_KINDS.has(event.kind)) continue;
    const line = describeEvent(view, event);
    if (line === null) continue;
    counts.set(line, (counts.get(line) ?? 0) + 1);
    for (const id of eventCardIds(event)) if (view.cards[id]) cardIds.add(id);
  }
  const moves = [...counts].map(([line, count]) => (count > 1 ? `${line.replace(/\.$/, "")} (×${count}).` : line));
  // The totals always show; the moves get what room is left.
  const totals: string[] = [];
  // Totalled from the pools rather than events: not every payment has an event.
  const credits = side === "corp" ? view.corp.credits : view.runner.credits;
  if (credits !== creditsBefore) {
    totals.push(`${who(view, side)} went from ${plural(creditsBefore, "credit")} to ${credits}.`);
  }
  if (drew > 0) totals.push(`${who(view, side)} drew ${plural(drew, "card")}.`);
  const room = TURN_RECAP_MAX_LINES - totals.length;
  return { lines: [...moves.slice(0, room), ...totals], more: Math.max(0, moves.length - room), cardIds: [...cardIds] };
}

function agendaPointsLabel(points: number): string {
  return `${points} agenda point${points === 1 ? "" : "s"}`;
}

/**
 * How a finished game was won, in a sentence. An agenda win gives the
 * winner's real total, which can pass the 7 needed (a 2-pointer taken at 6
 * makes 8). A Corp win short of 7 points, or with a flatline in the log, was
 * a flatline; a Runner win short of 7 was the Corp drawing from an empty R&D.
 */
export function winReason(state: GameState, log: readonly { event: LogEvent }[]): string {
  if (state.winner === "corp") {
    if (log.some((entry) => entry.event.kind === "flatlined") || state.corp.agendaPoints < AGENDA_POINTS_TO_WIN) {
      return "The Runner was flatlined: more damage than cards in their grip.";
    }
    return `The Corp scored ${agendaPointsLabel(state.corp.agendaPoints)}.`;
  }
  if (state.winner === "runner") {
    if (state.runner.agendaPoints >= AGENDA_POINTS_TO_WIN) return `The Runner stole ${agendaPointsLabel(state.runner.agendaPoints)}.`;
    return "The Corp had to draw from an empty R&D.";
  }
  return "Neither side won.";
}

/** Both identities by name, Corp first: "The Syndicate: Profit over Principle vs. The Catalyst: Convention Breaker". */
export function matchupLabel(identities: IdentityChoice): string {
  return `${getCard(identities.corp).title} vs. ${getCard(identities.runner).title}`;
}

/** The game-over repro string for bug reports. Card codes, not names, so it names each identity exactly. */
export function seedNote(game: { seed: number; humanSide: Side; difficulty: Difficulty; identities: IdentityChoice }): string {
  return `seed=${game.seed} you=${game.humanSide} vs ai=${game.difficulty} corp=${game.identities.corp} runner=${game.identities.runner}`;
}
