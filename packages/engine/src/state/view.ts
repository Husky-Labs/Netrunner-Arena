import type { CardCode } from "@netrunner/data";
import { ownerOfZone, type CardInstance, type Counters, type ZoneRef } from "./card.js";
import type { GameState } from "./game.js";
import { replaceIds } from "./hiddenIds.js";
import type { InstanceId } from "./ids.js";
import { isEffectPrompt, type Prompt } from "./prompt.js";
import type { RunState } from "./run.js";
import type { CorpState, RunnerState } from "./player.js";
import type { Side } from "./side.js";

/**
 * A card instance as seen by one viewer. `code` is null when that card's
 * identity is hidden from the viewer — see `isHiddenFrom` below for exactly
 * which zones that applies to (spec §3.4, §9.1: "view() must actually
 * redact... the bot gets the same redacted view the human would").
 *
 * `id` is the card's instance id, except for a card in the opponent's hand,
 * deck or facedown Archives: that one's id is its place in the pile, like
 * `hq-2` or `rd-0` (the top card), so it can't be followed from one view to
 * the next (see state/hiddenIds.ts). Everything else in the view names it the
 * same way.
 *
 * Counters (notably advancement) stay visible even on a hidden card: they
 * are physical tokens on the table in the real game and are public
 * information regardless of whether the card under them is rezzed.
 */
export interface RedactedCard {
  id: InstanceId;
  code: CardCode | null;
  zone: ZoneRef;
  facedown: boolean;
  rezzed: boolean;
  counters: Counters;
  hostedOn: InstanceId | null;
  hosted: InstanceId[];
}

export interface PlayerView {
  viewer: Side;
  turn: GameState["turn"];
  run: RunState | null;
  pendingPrompt: Prompt | null;
  winner: Side | "draw" | null;
  corp: CorpState;
  runner: RunnerState;
  cards: Record<InstanceId, RedactedCard>;
}

/**
 * Whether `card`'s identity is hidden from `viewer`. Own cards are always
 * visible to their owner, including their own face-down/unrezzed cards.
 */
export function isHiddenFrom(card: CardInstance, viewer: Side): boolean {
  const owner = ownerOfZone(card.zone);
  if (owner === viewer) return false;
  switch (card.zone.kind) {
    case "hq": // Corp hand — hidden from Runner
    case "rd": // R&D — order+identity hidden from Runner
    case "stack": // Runner deck — hidden from Corp
    case "grip": // Runner hand — hidden from Corp
    case "set-aside": // conservative default: hidden from the opponent
      return true;
    case "archives":
      return !card.zone.faceup;
    case "server-ice":
    case "server-root":
      return !card.rezzed;
    case "corp-score":
    case "runner-score":
    case "heap":
    case "rig-program":
    case "rig-hardware":
    case "rig-resource":
    case "identity":
      return false;
  }
}

function redactCard(card: CardInstance, viewer: Side, revealed: boolean): RedactedCard {
  return {
    id: card.id,
    code: !revealed && isHiddenFrom(card, viewer) ? null : card.code,
    zone: card.zone,
    facedown: card.facedown,
    rezzed: card.rezzed,
    counters: card.counters,
    hostedOn: card.hostedOn,
    hosted: card.hosted,
  };
}

const NO_COUNTERS: Counters = Object.freeze({ advancement: 0, credit: 0, virus: 0, power: 0, agenda: 0 });

/** A card in one of the opponent's piles: nothing about it but where it sits, unless it's being accessed. */
function pileCard(card: CardInstance, slotId: InstanceId, revealed: boolean): RedactedCard {
  return {
    id: slotId,
    code: revealed ? card.code : null,
    zone: card.zone,
    facedown: card.facedown,
    rezzed: false,
    counters: NO_COUNTERS,
    hostedOn: null,
    hosted: [],
  };
}

/** How a view names the card at `index` in one of the opponent's piles: "hq-2", "rd-0" (the top card). */
function pileSlotId(pile: string, index: number): InstanceId {
  return `${pile}-${index}` as InstanceId;
}

/** The opponent's piles whose cards `viewer` can't tell apart, each with the name its slot ids start with. */
function opponentPiles(state: GameState, viewer: Side): [string, readonly InstanceId[]][] {
  return viewer === "runner"
    ? [
        ["hq", state.corp.hq],
        ["rd", state.corp.rd],
        ["archives-facedown", state.corp.archivesFaceDown],
      ]
    : [
        ["grip", state.runner.grip],
        ["stack", state.runner.stack],
      ];
}

/**
 * The pending prompt as `viewer` may see it. An option naming a card is
 * labeled with the card's title, which would give away a card the other
 * player chooses from their own hidden hand or deck (Sprint, Hansei Review,
 * Mutual Favor); for a viewer who can't see that card, the label is just
 * "a card". Cards in the opponent's piles are named by slot (`slots`),
 * except in the ids of the viewer's own options, which are what they answer
 * with.
 */
function redactPrompt(state: GameState, viewer: Side, slots: ReadonlyMap<string, string>): Prompt | null {
  const prompt = state.pendingPrompt;
  if (!prompt) return null;
  const own = prompt.player === viewer;
  const options = prompt.options.map((option) => {
    if (typeof option === "string") return own ? option : (slots.get(option) ?? option);
    if (typeof option !== "object" || option === null) return option;
    let redacted = option as Record<string, unknown>;
    if (!own && "id" in redacted && "label" in redacted) {
      const card = state.cards[redacted.id as InstanceId];
      if (card && isHiddenFrom(card, viewer)) redacted = { ...redacted, label: "a card" };
    }
    const mapped = replaceIds(redacted, slots);
    return own && mapped !== redacted && "id" in redacted ? { ...mapped, id: redacted.id } : mapped;
  });
  const source = prompt.source === null ? null : ((slots.get(prompt.source) ?? prompt.source) as InstanceId);
  // `resume` is the engine's own bookkeeping and can name hidden cards.
  if (!("resume" in prompt) && source === prompt.source && options.every((option, i) => option === prompt.options[i])) return prompt;
  const shown = { ...prompt, options, source } as Prompt;
  if (isEffectPrompt(shown)) delete shown.resume;
  return shown;
}

/**
 * Redacted view for `forPlayer` (spec §3.4). The AI is only ever given
 * `view(state, botSide)` — never the raw GameState — so it cannot cheat by
 * construction (spec §9.1).
 */
export function view(state: GameState, forPlayer: Side): PlayerView {
  // A card the Runner is deciding whether to trash is mid-access, and
  // accessing reveals it to the Runner wherever it sits — the top of R&D, HQ,
  // an unrezzed remote. Without this the Runner (human or bot) would be
  // choosing whether to pay for a card they can't see.
  const beingAccessed = forPlayer === "runner" && state.pendingPrompt?.kind === "access-trash-decision" ? state.pendingPrompt.source : null;

  const piles = opponentPiles(state, forPlayer);
  const slots = new Map<string, string>();
  for (const [name, ids] of piles) ids.forEach((id, index) => slots.set(id, pileSlotId(name, index)));
  const inView = (ids: readonly InstanceId[]) => ids.map((id) => (slots.get(id) ?? id) as InstanceId);

  // Pile cards go in last, in pile order: where a card sits in `cards` must
  // say no more than its slot does.
  const cards: Record<InstanceId, RedactedCard> = {};
  for (const id of Object.keys(state.cards) as InstanceId[]) {
    if (!slots.has(id)) cards[id] = redactCard(state.cards[id]!, forPlayer, id === beingAccessed);
  }
  for (const [, ids] of piles) {
    for (const id of ids) {
      const card = state.cards[id];
      const slotId = slots.get(id) as InstanceId;
      if (card) cards[slotId] = pileCard(card, slotId, id === beingAccessed);
    }
  }

  return {
    viewer: forPlayer,
    turn: state.turn,
    run: replaceIds(state.run, slots),
    pendingPrompt: redactPrompt(state, forPlayer, slots),
    winner: state.winner,
    corp:
      forPlayer === "runner"
        ? { ...state.corp, hq: inView(state.corp.hq), rd: inView(state.corp.rd), archivesFaceDown: inView(state.corp.archivesFaceDown) }
        : state.corp,
    runner: forPlayer === "corp" ? { ...state.runner, grip: inView(state.runner.grip), stack: inView(state.runner.stack) } : state.runner,
    cards,
  };
}

/**
 * `forPlayer`'s view of a finished game with every card's identity shown —
 * the other side's hand, deck and face-down cards — for looking over the
 * final table. Ids and pile slots are as `view` names them. Until the game
 * is over it's exactly `view()`, so it can never leak a live game.
 */
export function revealedView(state: GameState, forPlayer: Side): PlayerView {
  const redacted = view(state, forPlayer);
  if (state.winner === null) return redacted;
  const cards = { ...redacted.cards };
  for (const [name, ids] of opponentPiles(state, forPlayer)) {
    ids.forEach((id, index) => {
      const slot = pileSlotId(name, index);
      if (cards[slot]) cards[slot] = { ...cards[slot]!, code: state.cards[id]!.code };
    });
  }
  for (const id of Object.keys(cards) as InstanceId[]) {
    const real = state.cards[id];
    if (real && cards[id]!.code === null) cards[id] = { ...cards[id]!, code: real.code };
  }
  return { ...redacted, cards };
}
