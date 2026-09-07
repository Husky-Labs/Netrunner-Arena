import { ALL_CARDS, asCardCode, type CardCode } from "@netrunner/data";
import { newGame, type GameState, type Side } from "@netrunner/engine";

const CORP_IDENTITY = asCardCode("30077");
const RUNNER_IDENTITY = asCardCode("30076");
const CORP_POOL: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "corp" && c.typeCode !== "identity").map((c) => c.code);
const RUNNER_POOL: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "runner" && c.typeCode !== "identity").map((c) => c.code);

function buildDeck(pool: readonly CardCode[], size: number): CardCode[] {
  const deck: CardCode[] = [];
  for (let i = 0; i < size; i++) deck.push(pool[i % pool.length]!);
  return deck;
}

export function baselineGame(seed = 7): GameState {
  return newGame({
    seed,
    corp: { identityCode: CORP_IDENTITY, deckCodes: buildDeck(CORP_POOL, 40) },
    runner: { identityCode: RUNNER_IDENTITY, deckCodes: buildDeck(RUNNER_POOL, 40) },
  });
}

export function decidingSide(state: GameState): Side {
  return state.pendingPrompt ? state.pendingPrompt.player : state.turn.activePlayer;
}

export { CORP_POOL, RUNNER_POOL };
