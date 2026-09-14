import { apply, legalActions, moveCard, seedRng, type GameState, type Side } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { chooseGameAction, type Difficulty } from "../src/index.js";
import { mulliganGame } from "./helpers/testGame.js";

/** Swaps `side`'s hand for the named cards, taken from their own deck. */
function withHand(state: GameState, side: Side, codes: string[]): GameState {
  const handZone = side === "corp" ? ({ kind: "hq" } as const) : ({ kind: "grip" } as const);
  const deckZone = side === "corp" ? ({ kind: "rd" } as const) : ({ kind: "stack" } as const);
  let s = state;
  for (const id of side === "corp" ? s.corp.hq : s.runner.grip) s = moveCard(s, id, deckZone);
  for (const code of codes) {
    const deck = side === "corp" ? s.corp.rd : s.runner.stack;
    const id = deck.find((cardId) => s.cards[cardId]!.code === code);
    if (!id) throw new Error(`no ${code} in the deck`);
    s = moveCard(s, id, handZone);
  }
  return s;
}

/** The Runner's mulligan prompt, the Corp having kept. */
function runnerPrompt(): GameState {
  const kept = apply(mulliganGame(), { type: "resolve-prompt", optionId: "keep" });
  expect(kept.state.pendingPrompt).toMatchObject({ player: "runner", kind: "mulligan" });
  return kept.state;
}

function answer(state: GameState, side: Side, difficulty: Difficulty = "normal"): string | null {
  const botRng = seedRng(3);
  const choice = chooseGameAction(state, side, legalActions(state, side), difficulty, botRng);
  expect(choice.botRng).toEqual(botRng);
  return choice.action.type === "resolve-prompt" ? choice.action.optionId : null;
}

// No ice and no economy: Luminal Transubstantiation, Seamless Launch, Sprint, Manegarm Skunkworks, Longevity Serum.
const CORP_NOTHING = ["30036", "30040", "30041", "30042", "30044"];
// No icebreaker and no economy: Carnivore, Botulus, Leech, Cookbook, Mutual Favor.
const RUNNER_NOTHING = ["30003", "30004", "30008", "30009", "30011"];

describe("bot mulligans (CR §1.6.6)", () => {
  it("the Corp mulligans a hand with no ice and no economy, at every difficulty", () => {
    const state = withHand(mulliganGame(), "corp", CORP_NOTHING);
    for (const difficulty of ["easy", "normal", "hard"] as const) expect(answer(state, "corp", difficulty)).toBe("mulligan");
  });

  it("the Corp keeps a hand with a piece of ice or an economy card", () => {
    expect(answer(withHand(mulliganGame(), "corp", [...CORP_NOTHING.slice(1), "30055"]), "corp")).toBe("keep"); // Ping
    expect(answer(withHand(mulliganGame(), "corp", [...CORP_NOTHING.slice(1), "30075"]), "corp")).toBe("keep"); // Hedge Fund
    expect(answer(withHand(mulliganGame(), "corp", [...CORP_NOTHING.slice(1), "30037"]), "corp")).toBe("keep"); // Nico Campaign
  });

  it("the Runner mulligans a hand with no icebreaker and no economy", () => {
    expect(answer(withHand(runnerPrompt(), "runner", RUNNER_NOTHING), "runner")).toBe("mulligan");
  });

  it("the Runner keeps a hand with an icebreaker or an economy card", () => {
    expect(answer(withHand(runnerPrompt(), "runner", [...RUNNER_NOTHING.slice(1), "30006"]), "runner")).toBe("keep"); // Cleaver
    expect(answer(withHand(runnerPrompt(), "runner", [...RUNNER_NOTHING.slice(1), "30030"]), "runner")).toBe("keep"); // Sure Gamble
    expect(answer(withHand(runnerPrompt(), "runner", [...RUNNER_NOTHING.slice(1), "30027"]), "runner")).toBe("keep"); // Telework Contract
  });

  it("decides from its own hand only: the Runner's hidden grip doesn't change the Corp's answer", () => {
    const corpHand = withHand(mulliganGame(), "corp", CORP_NOTHING);
    expect(answer(corpHand, "corp")).toBe("mulligan");
    expect(answer(withHand(corpHand, "runner", ["30006", "30030", "30015", "30016", "30027"]), "corp")).toBe("mulligan");
  });
});
