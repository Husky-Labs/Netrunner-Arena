import { getCard, type CardCode } from "@netrunner/data";
import { getCardScript, type Side } from "@netrunner/engine";

// Facts about a card read from its printed data and script, shared by the policies and the evaluator.

/** Printed strength: ice and icebreakers have one, anything else counts as 0. */
export function printedStrength(code: CardCode): number {
  const def = getCard(code);
  return "strength" in def ? (def.strength ?? 0) : 0;
}

/** Whether a subroutine's effect can end the run anywhere in it: outright, as a choice's option, or under a condition. */
export function canEndTheRun(effect: unknown): boolean {
  return containsKind(effect, (node) => node.kind === "endTheRun");
}

/** Effect kinds that give a player credits, straight away or loaded onto a card to take later. */
const CREDIT_EFFECT_KINDS: ReadonlySet<string> = new Set([
  "gainCredits",
  "loadCreditsToSelf",
  "takeCreditsFromSelf",
  "takeAllCreditsFromSelf",
  "gainCreditsPerSelfVirusCounter",
  "gainCreditsEqualToEventAccessCount",
]);

/** Whether anything nested in `value` (a card script, an effect) is an object with a `kind` that `matches`. */
function containsKind(value: unknown, matches: (node: { kind: string; side?: unknown }) => boolean): boolean {
  if (Array.isArray(value)) return value.some((item) => containsKind(item, matches));
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.kind === "string" && matches(record as { kind: string; side?: unknown })) return true;
  return Object.values(record).some((item) => containsKind(item, matches));
}

/** An economy card: one that makes its player credits. Ice and agendas that do (Tithe, Offworld Office) aren't what an opening hand counts on. */
export function isEconomy(code: CardCode, side: Side): boolean {
  const type = getCard(code).typeCode;
  return (
    type !== "ice" &&
    type !== "agenda" &&
    containsKind(getCardScript(code), (node) => CREDIT_EFFECT_KINDS.has(node.kind) && (node.side === undefined || node.side === side))
  );
}
