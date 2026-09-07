import { ALL_CARDS, asCardCode, type CardCode } from "@netrunner/data";
import type { GameSetup } from "@netrunner/engine";

/**
 * The System Gateway tutorial identities (no ability, no influence limit) —
 * used as the default identity for both sides. A full deckbuilder (choosing
 * among all identities, validating influence/deck-size) is explicit v1
 * stretch scope (spec §11); see docs/UI_STATUS.md.
 */
export const CORP_IDENTITY = asCardCode("30077");
export const RUNNER_IDENTITY = asCardCode("30076");

const CORP_POOL: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "corp" && c.typeCode !== "identity").map((c) => c.code);
const RUNNER_POOL: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "runner" && c.typeCode !== "identity").map((c) => c.code);

/**
 * A round-robin fill of the non-identity card pool, the same approach used
 * by the engine/AI test suites and the bot-vs-bot sim harness — not an
 * authentic, curated starter decklist. A real deckbuilder is out of scope
 * for v1 (spec §11); see docs/UI_STATUS.md for why this default was chosen.
 */
function buildDeck(pool: readonly CardCode[], size: number): CardCode[] {
  const deck: CardCode[] = [];
  for (let i = 0; i < size; i++) deck.push(pool[i % pool.length]!);
  return deck;
}

export function defaultGameSetup(seed: number): GameSetup {
  return {
    seed,
    corp: { identityCode: CORP_IDENTITY, deckCodes: buildDeck(CORP_POOL, 40) },
    runner: { identityCode: RUNNER_IDENTITY, deckCodes: buildDeck(RUNNER_POOL, 40) },
  };
}
