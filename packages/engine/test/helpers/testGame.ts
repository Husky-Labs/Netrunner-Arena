import { expect } from "vitest";
import { ALL_CARDS, asCardCode, getCard, type CardCode } from "@netrunner/data";
import { apply } from "../../src/actions/apply.js";
import { newCardInstance } from "../../src/state/card.js";
import type { GameSetup, GameState } from "../../src/state/game.js";
import { allocateInstanceId, type InstanceId } from "../../src/state/ids.js";
import type { Side } from "../../src/state/side.js";

const CORP_IDENTITY = asCardCode("30077"); // The Syndicate (tutorial, no ability)
const RUNNER_IDENTITY = asCardCode("30076"); // The Catalyst (tutorial, no ability)

const CORP_NON_IDENTITY_CODES: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "corp" && c.typeCode !== "identity").map((c) => c.code);

const RUNNER_NON_IDENTITY_CODES: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "runner" && c.typeCode !== "identity").map((c) => c.code);

/** N copies drawn round-robin from the pool — deck-legality (§5.5) isn't relevant to state-model tests. */
function buildDeck(pool: readonly CardCode[], size: number): CardCode[] {
  const deck: CardCode[] = [];
  for (let i = 0; i < size; i++) {
    deck.push(pool[i % pool.length]!);
  }
  return deck;
}

/** Both players keep their opening hands without being asked, so a test game starts in the Corp's first turn. Delete `mulligan` from the result to get the mulligan prompts. */
export function testSetup(overrides: Partial<GameSetup> = {}, deckSize = 40): GameSetup {
  return {
    seed: 1,
    mulligan: { corp: false, runner: false },
    corp: { identityCode: CORP_IDENTITY, deckCodes: buildDeck(CORP_NON_IDENTITY_CODES, deckSize) },
    runner: {
      identityCode: RUNNER_IDENTITY,
      deckCodes: buildDeck(RUNNER_NON_IDENTITY_CODES, deckSize),
    },
    ...overrides,
  };
}

/** Answers "Done" to the prompt installing into a server with other cards in it raises (CR §8.5.6), trashing nothing. A no-op without that prompt. */
export function finishInstall(state: GameState): GameState {
  const asks = state.pendingPrompt?.options.some((o) => (o as { effect?: { kind: string } }).effect?.kind === "finishCorpInstall");
  return asks ? apply(state, { type: "resolve-prompt", optionId: "done" }).state : state;
}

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

/**
 * Test-only: drops a specific card straight into HQ/the grip, bypassing the
 * shuffle, so a test can get a known card into hand without relying on deck
 * order.
 */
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

/**
 * Test-only: installs an agenda into a fresh remote and sets its advancement
 * counters directly to its scoring requirement, skipping the clicks/credits
 * it would normally take — most card tests care about the "on scored"
 * effect, not the advancing itself (that's covered by actions/rezScore.test.ts).
 */
export function installAndPrepareToScore(state: GameState, code: string): { state: GameState; cardId: InstanceId } {
  const def = getCard(asCardCode(code));
  if (def.typeCode !== "agenda") throw new Error(`${code} is not an agenda`);
  const placed = putInHand(state, "corp", code);
  const installed = apply(placed.state, {
    type: "click-install",
    cardId: placed.cardId,
    destination: { newRemote: true },
  });
  if (installed.error) throw new Error(`installAndPrepareToScore: ${installed.error.message}`);
  const cardId = installedId(installed);
  const card = installed.state.cards[cardId]!;
  const withAdvancement: GameState = {
    ...installed.state,
    cards: {
      ...installed.state.cards,
      [cardId]: { ...card, counters: { ...card.counters, advancement: def.advancementCost } },
    },
  };
  return { state: withAdvancement, cardId };
}

/**
 * The id of the card an install put on the table. A Corp card installed from
 * HQ gets a new id as it goes facedown (state/hiddenIds.ts), so the id it had
 * in hand no longer names it.
 */
export function installedId(result: { events: readonly { kind: string; [key: string]: unknown }[] }): InstanceId {
  const installed = result.events.filter((e) => e.kind === "installed");
  if (installed.length === 0) throw new Error("installedId: nothing was installed");
  return installed[installed.length - 1]!.cardId as InstanceId;
}

/** The ids the pending prompt offers: option names, card ids, or each `{ id }` option's id. Empty with no prompt. */
export function promptOptionIds(state: GameState): string[] {
  return (state.pendingPrompt?.options ?? []).map((o) => (typeof o === "string" ? o : (o as { id: string }).id));
}

/** Answers the pending prompt, failing the test if the answer is rejected. */
export function answerPrompt(state: GameState, optionId: string): GameState {
  const result = apply(state, { type: "resolve-prompt", optionId });
  expect(result.error).toBeUndefined();
  return result.state;
}
