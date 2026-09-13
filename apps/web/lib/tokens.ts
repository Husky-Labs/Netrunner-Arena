import type { Counters } from "@netrunner/engine";

export type TokenKind = keyof Counters;

export interface Token {
  kind: TokenKind;
  count: number;
  /** Spoken and tooltip form, e.g. "3 advancement tokens". */
  label: string;
}

const NAMES: Record<TokenKind, [singular: string, plural: string]> = {
  advancement: ["advancement token", "advancement tokens"],
  agenda: ["agenda counter", "agenda counters"],
  power: ["power counter", "power counters"],
  virus: ["virus counter", "virus counters"],
  credit: ["credit", "credits"],
};

/** Display order: advancement first, since it's what the other player watches most closely. */
const ORDER: readonly TokenKind[] = ["advancement", "agenda", "power", "virus", "credit"];

/** The tokens sitting on a card, in display order, leaving out any kind it has none of. */
export function cardTokens(counters: Counters): Token[] {
  return ORDER.filter((kind) => counters[kind] > 0).map((kind) => {
    const count = counters[kind];
    return { kind, count, label: `${count} ${NAMES[kind][count === 1 ? 0 : 1]}` };
  });
}
