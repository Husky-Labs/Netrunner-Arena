import { ALL_CARDS, asCardCode, type CardCode } from "@netrunner/data";
import type { GameSetup } from "../../src/state/game.js";

const CORP_IDENTITY = asCardCode("30077"); // The Syndicate (tutorial, no ability)
const RUNNER_IDENTITY = asCardCode("30076"); // The Catalyst (tutorial, no ability)

const CORP_NON_IDENTITY_CODES: CardCode[] = ALL_CARDS.filter(
  (c) => c.sideCode === "corp" && c.typeCode !== "identity"
).map((c) => c.code);

const RUNNER_NON_IDENTITY_CODES: CardCode[] = ALL_CARDS.filter(
  (c) => c.sideCode === "runner" && c.typeCode !== "identity"
).map((c) => c.code);

/** N copies drawn round-robin from the pool — deck-legality (§5.5) isn't relevant to state-model tests. */
function buildDeck(pool: readonly CardCode[], size: number): CardCode[] {
  const deck: CardCode[] = [];
  for (let i = 0; i < size; i++) {
    deck.push(pool[i % pool.length]!);
  }
  return deck;
}

export function testSetup(overrides: Partial<GameSetup> = {}, deckSize = 40): GameSetup {
  return {
    seed: 1,
    corp: { identityCode: CORP_IDENTITY, deckCodes: buildDeck(CORP_NON_IDENTITY_CODES, deckSize) },
    runner: {
      identityCode: RUNNER_IDENTITY,
      deckCodes: buildDeck(RUNNER_NON_IDENTITY_CODES, deckSize),
    },
    ...overrides,
  };
}
