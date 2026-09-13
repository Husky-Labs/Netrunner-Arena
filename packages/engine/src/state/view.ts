import type { CardCode } from "@netrunner/data";
import { ownerOfZone, type CardInstance, type Counters, type ZoneRef } from "./card.js";
import type { GameState } from "./game.js";
import type { InstanceId } from "./ids.js";
import type { Prompt } from "./prompt.js";
import type { RunState } from "./run.js";
import type { CorpState, RunnerState } from "./player.js";
import type { Side } from "./side.js";

/**
 * A card instance as seen by one viewer. `code` is null when that card's
 * identity is hidden from the viewer — see `isHiddenFrom` below for exactly
 * which zones that applies to (spec §3.4, §9.1: "view() must actually
 * redact... the bot gets the same redacted view the human would").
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

/**
 * The pending prompt as `viewer` may see it. An option naming a card is
 * labeled with the card's title, which would give away a card the other
 * player chooses from their own hidden hand or deck (Sprint, Hansei Review,
 * Mutual Favor); for a viewer who can't see that card, the label is just
 * "a card".
 */
function redactPrompt(state: GameState, viewer: Side): Prompt | null {
  const prompt = state.pendingPrompt;
  if (!prompt || prompt.player === viewer) return prompt;
  const options = prompt.options.map((option) => {
    if (typeof option !== "object" || option === null || !("id" in option) || !("label" in option)) return option;
    const card = state.cards[(option as { id: string }).id as InstanceId];
    return card && isHiddenFrom(card, viewer) ? { ...option, label: "a card" } : option;
  });
  return { ...prompt, options };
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
  const beingAccessed =
    forPlayer === "runner" && state.pendingPrompt?.kind === "access-trash-decision" ? state.pendingPrompt.source : null;
  const cards: Record<InstanceId, RedactedCard> = {};
  for (const id of Object.keys(state.cards) as InstanceId[]) {
    cards[id] = redactCard(state.cards[id]!, forPlayer, id === beingAccessed);
  }
  return {
    viewer: forPlayer,
    turn: state.turn,
    run: state.run,
    pendingPrompt: redactPrompt(state, forPlayer),
    winner: state.winner,
    corp: state.corp,
    runner: state.runner,
    cards,
  };
}
