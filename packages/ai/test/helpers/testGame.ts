import { ALL_CARDS, asCardCode, type CardCode } from "@netrunner/data";
import { decidingSide, newGame, type GameSetup, type GameState } from "@netrunner/engine";

export { decidingSide };

const CORP_IDENTITY = asCardCode("30077");
const RUNNER_IDENTITY = asCardCode("30076");
const CORP_POOL: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "corp" && c.typeCode !== "identity").map((c) => c.code);
const RUNNER_POOL: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "runner" && c.typeCode !== "identity").map((c) => c.code);

function buildDeck(pool: readonly CardCode[], size: number): CardCode[] {
  const deck: CardCode[] = [];
  for (let i = 0; i < size; i++) deck.push(pool[i % pool.length]!);
  return deck;
}

function setup(seed: number): GameSetup {
  return {
    seed,
    corp: { identityCode: CORP_IDENTITY, deckCodes: buildDeck(CORP_POOL, 40) },
    runner: { identityCode: RUNNER_IDENTITY, deckCodes: buildDeck(RUNNER_POOL, 40) },
  };
}

/** A game in the Corp's first turn, both players having kept their opening hands. */
export function baselineGame(seed = 7): GameState {
  return newGame({ ...setup(seed), mulligan: { corp: false, runner: false } });
}

/** A game at the Corp's mulligan prompt, as the sim and the app start one. */
export function mulliganGame(seed = 7): GameState {
  return newGame(setup(seed));
}

export { CORP_POOL, RUNNER_POOL };
