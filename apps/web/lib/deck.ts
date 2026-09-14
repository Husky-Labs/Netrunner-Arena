import { ALL_CARDS, asCardCode, deckCodes, deckForIdentity, type CardCode } from "@netrunner/data";
import type { GameSetup } from "@netrunner/engine";

/**
 * The System Gateway tutorial identities (no ability), which play the
 * starter decks — the default first game (spec §8).
 */
export const CORP_IDENTITY = asCardCode("30077");
export const RUNNER_IDENTITY = asCardCode("30076");

/** Which identity each side plays. */
export interface IdentityChoice {
  corp: CardCode;
  runner: CardCode;
}

export const DEFAULT_IDENTITIES: IdentityChoice = { corp: CORP_IDENTITY, runner: RUNNER_IDENTITY };

/** Every identity in the card pool, per side — what the home screen offers. */
export const CORP_IDENTITIES: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "corp" && c.typeCode === "identity").map((c) => c.code);
export const RUNNER_IDENTITIES: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "runner" && c.typeCode === "identity").map((c) => c.code);

/**
 * The game for `seed` with the chosen identities. Each identity plays its own
 * preconstructed deck (`deckForIdentity`, packages/data/src/decks.ts), so the
 * seed and identities fully determine the game.
 */
export function defaultGameSetup(seed: number, identities: IdentityChoice = DEFAULT_IDENTITIES): GameSetup {
  return {
    seed,
    corp: { identityCode: identities.corp, deckCodes: deckCodes(deckForIdentity(identities.corp)) },
    runner: { identityCode: identities.runner, deckCodes: deckCodes(deckForIdentity(identities.runner)) },
  };
}
