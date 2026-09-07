import { ALL_CARDS, asCardCode, type CardCode } from "@netrunner/data";
import { newCardInstance } from "../../src/state/card.js";
import type { GameSetup, GameState } from "../../src/state/game.js";
import { allocateInstanceId, type InstanceId } from "../../src/state/ids.js";
import type { Side } from "../../src/state/side.js";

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

/**
 * Test-only: drops a specific card straight into HQ/the grip, bypassing the
 * shuffle. Card scripts don't exist yet (M5), so tests need a direct way to
 * get a known card into hand to exercise install/play/rez/score mechanics.
 */
/** Test-only: places a specific card on top of R&D, bypassing the shuffle. */
export function putOnTopOfRD(state: GameState, code: string): { state: GameState; cardId: InstanceId } {
  const { id, nextSeq } = allocateInstanceId(state.nextInstanceSeq);
  const card = newCardInstance(id, asCardCode(code), { kind: "rd" });
  const next: GameState = {
    ...state,
    nextInstanceSeq: nextSeq,
    cards: { ...state.cards, [id]: card },
    corp: { ...state.corp, rd: [id, ...state.corp.rd] },
  };
  return { state: next, cardId: id };
}

export function putInHand(state: GameState, side: Side, code: string): { state: GameState; cardId: InstanceId } {
  const { id, nextSeq } = allocateInstanceId(state.nextInstanceSeq);
  const zone = side === "corp" ? ({ kind: "hq" } as const) : ({ kind: "grip" } as const);
  const card = newCardInstance(id, asCardCode(code), zone);
  const next: GameState = {
    ...state,
    nextInstanceSeq: nextSeq,
    cards: { ...state.cards, [id]: card },
    corp: side === "corp" ? { ...state.corp, hq: [...state.corp.hq, id] } : state.corp,
    runner: side === "runner" ? { ...state.runner, grip: [...state.runner.grip, id] } : state.runner,
  };
  return { state: next, cardId: id };
}
