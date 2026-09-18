import { getCard, type CardCode } from "@netrunner/data";
import type { LogEvent } from "./logEvent";
import type { Action, Counters, GameEvent, InstanceId, PlayerView, RedactedCard, ServerId, Side } from "@netrunner/engine";
import { listLabel } from "./eventText";
import { serverLabel } from "./labels";
import { SCORE_MOMENT_MS } from "./scoreMoment";

/** What became of one card the Runner accessed. */
export type AccessOutcome =
  | { kind: "stolen"; agendaPoints: number }
  | { kind: "trashed" }
  | { kind: "steal-prevented" }
  // Nothing to do with it, so it stays where it was.
  | { kind: "left" }
  // The AI Runner hasn't yet decided whether to pay to trash it.
  | { kind: "deciding" };

/** Damage a card did as it was accessed (Urtica Cipher), and what it cost the Runner. */
export interface AccessDamage {
  amount: number;
  damageType: "net" | "meat";
  /** The titles of the grip cards it trashed. */
  trashed: string[];
  flatlined: boolean;
}

export interface AccessedCard {
  cardId: InstanceId;
  code: CardCode | null;
  outcome: AccessOutcome;
  damage?: AccessDamage;
}

/** A `damage` event as an `AccessDamage`. The trashed cards are in the Runner's heap by now, face up for both players. */
function accessDamage(event: Extract<GameEvent, { kind: "damage" }>, view: Pick<PlayerView, "cards">): AccessDamage {
  return {
    amount: event.amount,
    damageType: event.damageType,
    trashed: event.cardIds.map((id) => {
      const code = view.cards[id]?.code;
      return code ? getCard(code as CardCode).title : "a card";
    }),
    flatlined: false,
  };
}

/** "3 net damage · Telework Contract, Carmen and VRcation trashed", ending "· flatlined" when the grip ran out. */
export function accessDamageText(damage: AccessDamage): string {
  const parts = [`${damage.amount} ${damage.damageType} damage`];
  if (damage.trashed.length > 0) parts.push(`${listLabel(damage.trashed)} trashed`);
  if (damage.flatlined) parts.push("flatlined");
  return parts.join(" · ");
}

/**
 * The damage the card behind an access decision did as it was accessed:
 * the latest `damage` event from it, as long as nothing else has happened
 * since that card was accessed. For `AccessPanel`, which shows the card
 * while the Runner decides and so keeps it out of the run's beats.
 */
export function damageOnAccess(events: readonly LogEvent[], cardId: InstanceId, view: Pick<PlayerView, "cards">): AccessDamage | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]!;
    if (event.kind === "damage" && event.sourceId === cardId) return accessDamage(event, view);
    if (event.kind === "accessed") return null;
  }
  return null;
}

const NO_COUNTERS: Counters = { advancement: 0, credit: 0, virus: 0, power: 0, agenda: 0 };

/**
 * An accessed card as `RunResult` draws it: face up, with the code the access
 * revealed. A card that went back into R&D or HQ is in the Runner's view only
 * under its slot (`rd-0`), never under the id the `accessed` event carries
 * (#37), so the view has nothing for it; it's drawn from the beat instead, in
 * the pile or root it was accessed from. It's never matched to a slot, which
 * would say where in the pile it went.
 */
export function accessedCardFace(view: Pick<PlayerView, "cards">, card: AccessedCard, serverId: ServerId): RedactedCard {
  const known = view.cards[card.cardId];
  if (known) return { ...known, code: card.code };
  const zone: RedactedCard["zone"] =
    serverId === "hq"
      ? { kind: "hq" }
      : serverId === "rd"
        ? { kind: "rd" }
        : serverId === "archives"
          ? { kind: "archives", faceup: true }
          : { kind: "server-root", serverId };
  return { id: card.cardId, code: card.code, zone, facedown: false, rezzed: false, counters: NO_COUNTERS, hostedOn: null, hosted: [] };
}

/**
 * One on-screen moment of a run's outcome, shown by `RunResult`: the cards
 * accessed in one go, or the run's final result. Agenda points landing in a
 * score area share the queue, shown by `ScoreMoment`: the Corp scoring, or
 * the Runner stealing, right after the card it stole.
 */
export type RunBeat =
  | {
      kind: "access";
      serverId: ServerId;
      /** Whether the human was the Runner, whose own accesses wait for them to move on. */
      byHuman: boolean;
      cards: AccessedCard[];
    }
  | {
      kind: "result";
      serverId: ServerId;
      /** Whether the human was the Runner, for "Your run" vs "Runner's run". */
      byHuman: boolean;
      outcome: "successful" | "failed" | "jacked-out";
      accessCount: number;
      stoleAgenda: boolean;
      /** The ice whose subroutine ended a failed run, when that's what ended it. */
      endedBy: InstanceId | null;
    }
  | {
      kind: "score";
      /** Who the points go to: the Corp scoring, or the Runner stealing. */
      side: Side;
      byHuman: boolean;
      cardId: InstanceId;
      code: CardCode | null;
      points: number;
      /** That side's agenda points once these land. */
      total: number;
    };

interface BeatInput {
  /** Every event one committed action (or AI step) produced, in order. */
  events: readonly GameEvent[];
  /** The action that produced them — the only way to tell a jack-out from any other failed run. */
  action: Action | null;
  /** The human's view after the events. */
  viewAfter: PlayerView;
  humanSide: Side;
  /** The server under attack before the action, if a run was already underway. */
  attackedServer: ServerId | null;
  /**
   * Which card `viewAfter.pendingPrompt` is about, taken from the game state
   * rather than the view. A card in HQ or R&D reaches the Runner's view only
   * under its slot id (`hq-2`, #37), while the `accessed` event — and so the
   * beat — carries its real id, so the view's own `source` never matches it
   * (#113).
   */
  promptSource: InstanceId | null;
}

/**
 * The run-outcome moments in one batch of events, and the agenda points
 * scored or stolen in it. Card identities come from the `accessed` events
 * themselves, not the view: by now an accessed R&D or HQ card is hidden from
 * the Runner again. A steal's points follow the access they came from.
 *
 * A card awaiting the human's own trash decision is left out, since
 * `AccessPanel` is already showing it. When that decision resolves, the
 * trash arrives in a later batch with no `accessed` event and becomes its
 * own beat.
 */
export function runBeatsFromEvents({ events, action, viewAfter, humanSide, attackedServer, promptSource }: BeatInput): RunBeat[] {
  const beats: RunBeat[] = [];
  let serverId = attackedServer;
  let group: AccessedCard[] = [];
  let steals: RunBeat[] = [];
  let lastSubroutineIce: InstanceId | null = null;
  let endedBy: InstanceId | null = null;

  const inGroup = (id: unknown) => group.find((card) => card.cardId === id);
  const flush = () => {
    if (group.length > 0 && serverId !== null) beats.push({ kind: "access", serverId, byHuman: humanSide === "runner", cards: group });
    beats.push(...steals);
    group = [];
    steals = [];
  };
  const score = (side: Side, cardId: InstanceId, code: CardCode | null, points: unknown): RunBeat => ({
    kind: "score",
    side,
    byHuman: side === humanSide,
    cardId,
    code,
    points: typeof points === "number" ? points : 0,
    total: 0,
  });

  for (const event of events) {
    switch (event.kind) {
      case "run-initiated":
      case "breach-begins":
        if (typeof event.serverId === "string") serverId = event.serverId as ServerId;
        break;
      case "subroutine-resolved":
        if (typeof event.iceId === "string") lastSubroutineIce = event.iceId as InstanceId;
        break;
      case "run-ends":
        endedBy = event.successful === false ? lastSubroutineIce : null;
        break;
      case "accessed":
        group.push({
          cardId: event.cardId as InstanceId,
          code: typeof event.code === "string" ? (event.code as CardCode) : null,
          outcome: { kind: "left" },
        });
        break;
      case "damage": {
        const card = inGroup(event.sourceId);
        if (card) card.damage = accessDamage(event, viewAfter);
        break;
      }
      case "flatlined": {
        const damaged = group.find((card) => card.damage);
        if (damaged?.damage) damaged.damage.flatlined = true;
        break;
      }
      case "stolen": {
        const card = inGroup(event.cardId);
        if (card) card.outcome = { kind: "stolen", agendaPoints: typeof event.agendaPoints === "number" ? event.agendaPoints : 0 };
        const cardId = event.cardId as InstanceId;
        steals.push(score("runner", cardId, card?.code ?? viewAfter.cards[cardId]?.code ?? null, event.agendaPoints));
        break;
      }
      case "scored": {
        const cardId = event.cardId as InstanceId;
        beats.push(score("corp", cardId, viewAfter.cards[cardId]?.code ?? null, event.agendaPoints));
        break;
      }
      case "steal-prevented": {
        const card = inGroup(event.cardId);
        if (card) card.outcome = { kind: "steal-prevented" };
        break;
      }
      case "trashed": {
        if (event.side !== "corp" || event.by !== "runner") break;
        const cardId = event.cardId as InstanceId;
        const card = inGroup(cardId);
        if (card) card.outcome = { kind: "trashed" };
        else group.push({ cardId, code: viewAfter.cards[cardId]?.code ?? null, outcome: { kind: "trashed" } });
        break;
      }
      case "run-complete": {
        if (typeof event.serverId === "string") serverId = event.serverId as ServerId;
        flush();
        if (serverId === null) break;
        const successful = event.successful === true;
        // Jacking out is usually the action itself, but a card can offer it mid-encounter (Karunā).
        const jackedOut = !successful && (action?.type === "jack-out" || events.some((e) => e.kind === "jacked-out"));
        beats.push({
          kind: "result",
          serverId,
          byHuman: humanSide === "runner",
          outcome: successful ? "successful" : jackedOut ? "jacked-out" : "failed",
          accessCount: typeof event.accessCount === "number" ? event.accessCount : 0,
          stoleAgenda: event.stoleAgenda === true,
          endedBy: successful || jackedOut ? null : endedBy,
        });
        break;
      }
      default:
        // Every other kind of event has nothing to show in a run's result.
        break;
    }
  }

  const prompt = viewAfter.pendingPrompt;
  if (prompt?.kind === "access-trash-decision" && promptSource) {
    if (prompt.player === humanSide) {
      group = group.filter((card) => card.cardId !== promptSource);
    } else {
      const card = inGroup(promptSource);
      if (card) card.outcome = { kind: "deciding" };
    }
  }
  flush();
  // Each score's running total, counted back from the totals after the batch.
  const total = { corp: viewAfter.corp.agendaPoints, runner: viewAfter.runner.agendaPoints };
  for (let i = beats.length - 1; i >= 0; i--) {
    const beat = beats[i]!;
    if (beat.kind !== "score") continue;
    beat.total = total[beat.side];
    total[beat.side] -= beat.points;
  }
  return beats;
}

/**
 * Agenda points on their way to `side`'s readout, and the agendas they come
 * from: queued scores that haven't reached it yet. The readout leaves them
 * out until `ScoreMoment` lands them (`landedId`), so the number ticks up as
 * they arrive rather than before.
 */
export function scoresInFlight(beats: readonly (RunBeat & { id: number })[], side: Side, landedId: number | null): { points: number; cardIds: InstanceId[] } {
  const flying = beats.filter(
    (beat): beat is Extract<RunBeat, { kind: "score" }> & { id: number } => beat.kind === "score" && beat.side === side && beat.id !== landedId
  );
  return { points: flying.reduce((sum, beat) => sum + beat.points, 0), cardIds: flying.map((beat) => beat.cardId) };
}

/**
 * How long a beat stays up unless dismissed, or null for one that waits for
 * the human: the cards they accessed on their own run. The AI's accesses
 * time out so its turn doesn't stall, and more cards take longer to read.
 */
export function runBeatDurationMs(beat: RunBeat): number | null {
  if (beat.kind === "result") return 1600;
  if (beat.kind === "score") return SCORE_MOMENT_MS;
  if (beat.byHuman) return null;
  return Math.min(1500 + 500 * (beat.cards.length - 1), 3500);
}

/** The most a hover can add to one beat's time on screen, in all, so a pointer left resting on the AI's accessed cards can't stall its turn. */
export const RUN_BEAT_MAX_HOLD_MS = 5000;

/**
 * A timed beat's countdown. `running` counts down to `endsAt`; `held` is
 * stopped by a hover with `remainingMs` left, and ends once it has spent
 * `holdLeftMs`, the hold budget it had when it stopped.
 */
export type RunBeatTimer =
  { state: "running"; endsAt: number; holdLeftMs: number } | { state: "held"; remainingMs: number; heldAt: number; holdLeftMs: number };

export function startRunBeatTimer(durationMs: number, now: number): RunBeatTimer {
  return { state: "running", endsAt: now + durationMs, holdLeftMs: RUN_BEAT_MAX_HOLD_MS };
}

/** Stops the countdown, unless it's already stopped or the beat has used up its hold. */
export function holdRunBeatTimer(timer: RunBeatTimer, now: number): RunBeatTimer {
  if (timer.state === "held" || timer.holdLeftMs <= 0) return timer;
  return { state: "held", remainingMs: Math.max(0, timer.endsAt - now), heldAt: now, holdLeftMs: timer.holdLeftMs };
}

/** Restarts a stopped countdown with the time it had left, charging the hold to its budget. */
export function releaseRunBeatTimer(timer: RunBeatTimer, now: number): RunBeatTimer {
  if (timer.state === "running") return timer;
  const held = Math.min(Math.max(0, now - timer.heldAt), timer.holdLeftMs);
  return { state: "running", endsAt: now + timer.remainingMs, holdLeftMs: timer.holdLeftMs - held };
}

/** How long until the timer next needs attention: the beat ending if it's running, its hold running out if it's held. */
export function runBeatTimerDueInMs(timer: RunBeatTimer, now: number): number {
  return Math.max(0, timer.state === "running" ? timer.endsAt - now : timer.heldAt + timer.holdLeftMs - now);
}

/** The stamp across an accessed card (null for a card nothing happened to) and the caption under it. */
export function accessOutcomeText(outcome: AccessOutcome, serverId: ServerId): { stamp: string | null; caption: string } {
  switch (outcome.kind) {
    case "stolen":
      return { stamp: "Stolen", caption: `+${outcome.agendaPoints} agenda point${outcome.agendaPoints === 1 ? "" : "s"}` };
    case "trashed":
      return { stamp: "Trashed", caption: "Sent to Archives" };
    case "steal-prevented":
      return { stamp: "Not stolen", caption: "Can't be stolen this run" };
    case "deciding":
      return { stamp: null, caption: "Runner deciding whether to trash" };
    case "left":
      if (serverId === "hq") return { stamp: null, caption: "Goes back to HQ" };
      return { stamp: null, caption: `Stays in ${serverLabel(serverId)}` };
  }
}

export function runResultText(beat: Extract<RunBeat, { kind: "result" }>, endedByTitle: string | null): { headline: string; detail: string } {
  const parts = [`${beat.byHuman ? "Your run" : "Runner's run"} on ${serverLabel(beat.serverId)}`];
  if (beat.outcome === "successful") {
    parts.push(beat.accessCount === 0 ? "no cards accessed" : `${beat.accessCount} card${beat.accessCount === 1 ? "" : "s"} accessed`);
    if (beat.stoleAgenda) parts.push("agenda stolen");
  } else if (beat.outcome === "failed" && endedByTitle) {
    parts.push(`ended by ${endedByTitle}`);
  }
  const headline = beat.outcome === "successful" ? "Run successful" : beat.outcome === "failed" ? "Run failed" : "Jacked out";
  return { headline, detail: parts.join(" · ") };
}

/**
 * Where `RunResult` shows a beat: mid-table, or set aside in a compact column
 * at the table's left edge while the human has a decision up (the trash
 * decision in `AccessPanel`, or any `PromptBar` prompt). On a multi-card
 * access the next card's decision opens while the last card's beat is still
 * up; set aside, that card stays readable without covering the decision or
 * the table cards a prompt asks you to click.
 */
export function runBeatPlacement(view: Pick<PlayerView, "viewer" | "pendingPrompt" | "winner">): "center" | "aside" {
  return view.winner === null && view.pendingPrompt?.player === view.viewer ? "aside" : "center";
}

/** The grid for accessed cards set aside: one column of cards while two fit down the edge, then more columns of smaller cards. */
export function asideCardLayout(count: number): { columns: 1 | 2 | 3; cardWidthRem: number } {
  if (count <= 2) return { columns: 1, cardWidthRem: 7 };
  if (count <= 4) return { columns: 2, cardWidthRem: 5.5 };
  if (count <= 6) return { columns: 2, cardWidthRem: 4.5 };
  return { columns: 3, cardWidthRem: 4 };
}
