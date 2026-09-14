import { describe, expect, it } from "vitest";
import { explainCardUnavailable } from "../../src/actions/explain.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("explainCardUnavailable — UI hint for an empty action list", () => {
  it("explains a too-expensive install with the actual numbers, not just 'cannot afford'", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const short = { ...base, runner: { ...base.runner, credits: 1 } };
    const { state, cardId } = putInHand(short, "runner", "30003"); // Carnivore, cost 4
    expect(explainCardUnavailable(state, "runner", cardId)).toBe("Costs 4c and you have 1c.");
  });

  it("returns null once the card is actually affordable — nothing extra to explain", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const flush = { ...base, runner: { ...base.runner, credits: 10 } };
    const { state, cardId } = putInHand(flush, "runner", "30003");
    expect(explainCardUnavailable(state, "runner", cardId)).toBeNull();
  });

  it("falls back to the underlying reason when the blocker isn't credits (e.g. not enough memory units)", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const flush = {
      ...base,
      runner: { ...base.runner, credits: 20, memoryUnits: { ...base.runner.memoryUnits, used: base.runner.memoryUnits.available } },
    };
    const { state, cardId } = putInHand(flush, "runner", "30008"); // Leech, a program (has a memory cost)
    expect(explainCardUnavailable(state, "runner", cardId)).toBe("Needs 1 MU and only 0 MU is free.");
  });

  it("names the missing target when a card has nothing to choose (Seamless Launch on turn 1)", () => {
    const { state, cardId } = putInHand(newGame(testSetup()), "corp", "30040");
    expect(explainCardUnavailable(state, "corp", cardId)).toBe(
      "No legal target: needs an installed card you didn't install this turn"
    );
  });

  it("says nothing extra when it isn't this side's turn to act", () => {
    const base = newGame(testSetup()); // Corp goes first (CR §2.4) — it's not the Runner's turn yet
    expect(base.turn.activePlayer).toBe("corp");
    const short = { ...base, runner: { ...base.runner, credits: 0 } };
    const { state, cardId } = putInHand(short, "runner", "30003");
    expect(explainCardUnavailable(state, "runner", cardId)).toBeNull();
  });

  it("names the play condition that isn't met", () => {
    const base = newGame(testSetup()); // the Corp's first turn: the Runner is untagged and hasn't run
    const retribution = putInHand(base, "corp", "30065");
    expect(explainCardUnavailable(retribution.state, "corp", retribution.cardId)).toBe("Play only if the Runner is tagged.");
    const publicTrail = putInHand(base, "corp", "30057");
    expect(explainCardUnavailable(publicTrail.state, "corp", publicTrail.cardId)).toBe(
      "Play only if the Runner made a successful run during their last turn."
    );
  });

  it("blames clicks, not credits, when the credits are there but the clicks aren't", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const noClicks = { ...base, runner: { ...base.runner, clicks: 0, credits: 10 } };
    const { state, cardId } = putInHand(noClicks, "runner", "30003"); // Carnivore, cost 4
    expect(explainCardUnavailable(state, "runner", cardId)).toBe("Not enough clicks.");
  });
});
