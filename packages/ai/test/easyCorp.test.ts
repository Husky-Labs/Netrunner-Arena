import { deckCodes, getCard, getDeck } from "@netrunner/data";
import { apply, decidingSide, legalActions, newGame, seedRng, type GameState } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { chooseGameAction } from "../src/index.js";

const GAMES = 20;

/** An Easy vs Easy game of the app's default decks, played until the Corp's third turn is over (turn 6 begins). */
function afterCorpTurnThree(seed: number): GameState {
  const corpDeck = getDeck("tutorial-syndicate");
  const runnerDeck = getDeck("tutorial-catalyst");
  let state = newGame({
    seed,
    corp: { identityCode: corpDeck.identity, deckCodes: deckCodes(corpDeck) },
    runner: { identityCode: runnerDeck.identity, deckCodes: deckCodes(runnerDeck) },
  });
  let rngs = { corp: seedRng(seed * 2 + 1), runner: seedRng(seed * 2 + 2) };
  while (state.winner === null && state.turn.turnNumber < 6) {
    const side = decidingSide(state);
    const choice = chooseGameAction(state, side, legalActions(state, side), "easy", rngs[side]);
    rngs = { ...rngs, [side]: choice.botRng };
    const result = apply(state, choice.action);
    expect(result.error).toBeUndefined();
    state = result.state;
  }
  return state;
}

describe("Easy Corp (issue #48)", () => {
  it("installs ice by the end of its third turn in at least 90% of games", () => {
    let iced = 0;
    for (let seed = 1; seed <= GAMES; seed++) {
      const state = afterCorpTurnThree(seed);
      const ice = Object.values(state.corp.servers).flatMap((server) => server.ice);
      if (ice.some((id) => getCard(state.cards[id]!.code).typeCode === "ice")) iced += 1;
    }
    expect(iced).toBeGreaterThanOrEqual(GAMES * 0.9);
  });
});
