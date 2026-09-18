import { getCard } from "@netrunner/data";
import { getCardScript, type Action, type InstanceId, type PlayerView, type RedactedCard } from "@netrunner/engine";
import type { DiscardPile } from "./piles";

/** The cards among the options of the viewer's pending prompt. None for an access decision, whose options aren't cards, or for a prompt that's the opponent's to answer. */
function promptOptionCards(view: PlayerView): RedactedCard[] {
  const prompt = view.pendingPrompt;
  if (!prompt || prompt.player !== view.viewer || prompt.kind === "access-trash-decision") return [];
  return prompt.options
    .map((option) => (typeof option === "string" ? option : (option as { id?: unknown }).id))
    .map((id) => (typeof id === "string" ? view.cards[id as InstanceId] : undefined))
    .filter((card): card is RedactedCard => card !== undefined);
}

/**
 * Cards the viewer's pending prompt lets them choose by clicking the card
 * itself: options that are cards on the table or in the hand (a card to
 * discard, to trash, to shuffle into R&D).
 */
export function promptCardIds(view: PlayerView): Set<InstanceId> {
  return new Set(
    promptOptionCards(view)
      .filter((card) => TABLE_ZONES.has(card.zone.kind))
      .map((card) => card.id)
  );
}

/**
 * Face-up cards the viewer's pending prompt offers that aren't drawn anywhere
 * to click: an icebreaker in the stack (Mutual Favor), a card in Archives.
 * `PromptBar` draws these as cards, so each can be read before it's chosen
 * (issue #31).
 */
export function offTablePromptCardIds(view: PlayerView): Set<InstanceId> {
  return new Set(
    promptOptionCards(view)
      .filter((card) => card.code !== null && !TABLE_ZONES.has(card.zone.kind))
      .map((card) => card.id)
  );
}

/**
 * Whether the viewer's pending prompt offers a card from this discard pile.
 * The prompt then shows those cards itself (`PromptBar` or `CardPicker`), so
 * the pile doesn't open `PileViewer` over it.
 */
export function promptChoosesFromPile(view: PlayerView, pile: DiscardPile): boolean {
  return promptOptionCards(view).some((card) => card.zone.kind === pile);
}

/** Zones whose cards are each drawn on the table or in the hand, so they can glow and be clicked. R&D, the stack and Archives are only piles. */
const TABLE_ZONES: ReadonlySet<string> = new Set(["hq", "grip", "server-ice", "server-root", "rig-program", "rig-hardware", "rig-resource"]);

/** A `choose-card`-style prompt option, as the engine hands it to the view (see `state/prompt.ts`). */
interface CardOption {
  id: string;
  label: string;
}

function isCardOption(option: unknown): option is CardOption {
  return (
    typeof option === "object" &&
    option !== null &&
    typeof (option as { id?: unknown }).id === "string" &&
    typeof (option as { label?: unknown }).label === "string"
  );
}

/** Above this many card options, a button row is a wall of text — `PromptBar` switches to `CardPicker` instead (issue #7). */
const CARD_PICKER_THRESHOLD = 8;

/**
 * The options for the pending prompt, when it's a `choose-card`(-subroutine)
 * prompt with too many options to read as a button row and none of them are
 * already visible on the table (Malapert Data Vault's R&D search is the
 * motivating case — every option is a card buried in a 26-card deck).
 * `null` otherwise, so `PromptBar` falls back to its normal button row.
 */
export function cardPickerOptions(view: PlayerView): CardOption[] | null {
  const prompt = view.pendingPrompt;
  if (!prompt || prompt.player !== view.viewer) return null;
  if (prompt.kind !== "choose-card" && prompt.kind !== "choose-card-subroutine") return null;
  const cardOptions = prompt.options.filter(isCardOption).filter((option) => option.id !== "done");
  if (cardOptions.length <= CARD_PICKER_THRESHOLD) return null;
  const onTable = promptCardIds(view);
  if (cardOptions.some((option) => onTable.has(option.id as InstanceId))) return null;
  return cardOptions;
}

/** Which card instance (if any) an Action is "about", for building the per-card contextual menu (spec §10.3). */
export function actionCardId(action: Action): InstanceId | null {
  switch (action.type) {
    case "click-install":
    case "use-ability":
    case "click-advance":
    case "play":
    case "rez":
    case "score":
      return action.cardId;
    case "click-trash-resource":
      return action.targetId;
    case "break-subroutines":
    case "pump-strength":
      return action.breakerId;
    default:
      return null;
  }
}

export function actionsForCard(actions: readonly Action[], cardId: InstanceId): Action[] {
  return actions.filter((a) => actionCardId(a) === cardId);
}

/** Actions with no associated card — always-available basic actions plus run/prompt/run-phase controls. */
export function globalActions(actions: readonly Action[]): Action[] {
  return actions.filter((a) => actionCardId(a) === null && a.type !== "run" && a.type !== "resolve-prompt");
}

export function runActions(actions: readonly Action[]): Extract<Action, { type: "run" }>[] {
  return actions.filter((a): a is Extract<Action, { type: "run" }> => a.type === "run");
}

export function promptActions(actions: readonly Action[]): Extract<Action, { type: "resolve-prompt" }>[] {
  return actions.filter((a): a is Extract<Action, { type: "resolve-prompt" }> => a.type === "resolve-prompt");
}

/**
 * Every card instance with at least one legal action right now — a "you can
 * act on this" highlight, distinct from selection or the AI-touch pulse.
 * Reused for both the brief's "legal/playable hand cards get a subtle
 * highlight" and "highlight installed icebreakers capable of interacting
 * with [the current ice]": `legalActions` already reflects exactly what's
 * legal given the current game state, so this same computation naturally
 * lights up hand cards during a normal turn and breakers during an
 * encounter, with no special-casing.
 */
export function legalCardIds(actions: readonly Action[]): Set<InstanceId> {
  const ids = new Set<InstanceId>();
  for (const action of actions) {
    const id = actionCardId(action);
    if (id !== null) ids.add(id);
  }
  return ids;
}

/** The Runner's installed card with a `trashWhileAccessing` ability (Carnivore): its title and how many grip cards it costs. */
export function trashWhileAccessingCard(view: PlayerView): { title: string; gripCost: number } | null {
  const rig = view.runner.rig;
  for (const id of [...rig.programs, ...rig.hardware, ...rig.resources]) {
    const code = view.cards[id]?.code;
    const ability = code ? getCardScript(code)?.trashWhileAccessing : undefined;
    if (code && ability) return { title: getCard(code).title, gripCost: ability.gripCost };
  }
  return null;
}

/**
 * How the viewer's pending prompt lets them pick cards from their own hand:
 * a discard to hand size, a grip cost (Carnivore's), or a `choose-card` prompt
 * over HQ (Longevity Serum, Sprint, Hansei Review). Clicking a hand card only
 * picks it; the prompt bar commits the picks (issue #92), so reading a hand
 * card never chooses it by accident. Null when the prompt offers no hand
 * cards, or isn't the viewer's.
 */
export interface HandPickPrompt {
  kind: "discard" | "grip-cost" | "choose";
  /** For "grip-cost": the card whose cost it is. */
  costOf: string | null;
  /** The hand cards among the prompt's options. */
  cards: ReadonlySet<InstanceId>;
  /** The most cards that can be picked. */
  limit: number;
  /** Whether exactly `limit` must be picked: a discard or cost is owed in full. */
  exact: boolean;
  /** For "choose": what happens to each card (a `CardAction` kind, e.g. "trash"). */
  cardAction: string | null;
  /** For "choose": whether the prompt can be ended early (it has a "done" option), and every other option is a hand card, so committing the picks ends it. */
  finishesOnCommit: boolean;
}

export function handPickPrompt(view: PlayerView): HandPickPrompt | null {
  const prompt = view.pendingPrompt;
  if (!prompt || prompt.player !== view.viewer) return null;
  const handZone = view.viewer === "corp" ? "hq" : "grip";
  const cards = new Set(
    promptOptionCards(view)
      .filter((card) => card.zone.kind === handZone)
      .map((card) => card.id)
  );
  if (cards.size === 0) return null;
  if (prompt.kind === "discard-to-hand-size" || prompt.kind === "grip-trash-cost") {
    return {
      kind: prompt.kind === "discard-to-hand-size" ? "discard" : "grip-cost",
      costOf: prompt.kind === "grip-trash-cost" ? (trashWhileAccessingCard(view)?.title ?? null) : null,
      cards,
      limit: prompt.max,
      exact: true,
      cardAction: null,
      finishesOnCommit: false,
    };
  }
  if (prompt.kind !== "choose-card" && prompt.kind !== "choose-card-subroutine") return null;
  const ids = prompt.options.filter(isCardOption).map((option) => option.id);
  const others = ids.filter((id) => id !== "done" && !cards.has(id as InstanceId));
  return {
    kind: "choose",
    costOf: null,
    cards,
    limit: Math.min(prompt.picksLeft ?? 1, cards.size),
    exact: false,
    cardAction: prompt.cardAction ?? null,
    finishesOnCommit: ids.includes("done") && others.length === 0,
  };
}

/** The hand cards picked so far for the viewer's pending prompt: still offered, at most as many as it takes. Empty for a prompt without hand picks. */
export function handPicks(view: PlayerView, picks: readonly InstanceId[]): InstanceId[] {
  const pick = handPickPrompt(view);
  if (!pick) return [];
  return picks.filter((id) => pick.cards.has(id)).slice(0, pick.limit);
}

/** Picks or unpicks a hand card. With as many picked as the prompt takes, a new pick replaces the oldest. */
export function toggleHandPick(picks: readonly InstanceId[], id: InstanceId, limit: number): InstanceId[] {
  if (picks.includes(id)) return picks.filter((picked) => picked !== id);
  return [...picks, id].slice(-Math.max(1, limit));
}
