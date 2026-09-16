import { getCard, type CardCode } from "@netrunner/data";
import { getCardScript, KEEP_HAND, TAKE_MULLIGAN, view, type Action, type GameState, type PlayerView, type Side } from "@netrunner/engine";

/** Effect kinds that give a player credits, straight away or loaded onto a card to take later. */
const CREDIT_EFFECT_KINDS: ReadonlySet<string> = new Set([
  "gainCredits",
  "loadCreditsToSelf",
  "takeCreditsFromSelf",
  "takeAllCreditsFromSelf",
  "gainCreditsPerSelfVirusCounter",
  "gainCreditsEqualToEventAccessCount",
]);

/** Whether anything in a card script (played, triggered or used) gives `side` credits. */
function givesCredits(value: unknown, side: Side): boolean {
  if (Array.isArray(value)) return value.some((item) => givesCredits(item, side));
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.kind === "string" && CREDIT_EFFECT_KINDS.has(record.kind) && (record.side === undefined || record.side === side)) return true;
  return Object.values(record).some((item) => givesCredits(item, side));
}

/** An economy card: one that makes its player credits. Ice and agendas that do (Tithe, Offworld Office) aren't what an opening hand counts on. */
export function isEconomy(code: CardCode, side: Side): boolean {
  const type = getCard(code).typeCode;
  return type !== "ice" && type !== "agenda" && givesCredits(getCardScript(code), side);
}

/**
 * The bots' mulligan rule (CR §1.6.6), read from `side`'s own view of its
 * hand: the Corp redraws a hand with no ice and no economy, the Runner one
 * with no icebreaker and no economy. Otherwise they keep.
 */
export function wantsMulligan(playerView: PlayerView, side: Side): boolean {
  const hand = side === "corp" ? playerView.corp.hq : playerView.runner.grip;
  const codes = hand.map((id) => playerView.cards[id]?.code).filter((code): code is CardCode => !!code);
  if (codes.some((code) => isEconomy(code, side))) return false;
  return side === "corp"
    ? !codes.some((code) => getCard(code).typeCode === "ice")
    : !codes.some((code) => getCard(code).subtypes.includes("Icebreaker"));
}

/** The bot's answer to its own mulligan prompt, or null when none is up. */
export function mulliganAction(state: GameState, side: Side, actions: readonly Action[]): Action | null {
  const playerView = view(state, side);
  if (playerView.pendingPrompt?.kind !== "mulligan" || playerView.pendingPrompt.player !== side) return null;
  const optionId = wantsMulligan(playerView, side) ? TAKE_MULLIGAN : KEEP_HAND;
  return actions.find((action) => action.type === "resolve-prompt" && action.optionId === optionId) ?? null;
}
