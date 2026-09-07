import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { newGame } from "../../src/state/game.js";
import { fireTriggers } from "../../src/effects/triggers.js";
import { testSetup } from "../helpers/testGame.js";

function withNBN() {
  const setup = testSetup();
  return { ...setup, corp: { ...setup.corp, identityCode: asCardCode("30051") } };
}

describe("30051 NBN: Reality Plus", () => {
  it("gains 2 credits the first time the Runner is tagged each turn", () => {
    const state = newGame(withNBN());
    const creditsBefore = state.corp.credits;
    const result = fireTriggers(state, [{ kind: "tagged", amount: 1 }]);
    expect(result.state.corp.credits).toBe(creditsBefore + 2);
  });

  it("does not trigger a second time in the same turn", () => {
    const state = newGame(withNBN());
    const first = fireTriggers(state, [{ kind: "tagged", amount: 1 }]);
    const creditsAfterFirst = first.state.corp.credits;
    const second = fireTriggers(first.state, [{ kind: "tagged", amount: 1 }]);
    expect(second.state.corp.credits).toBe(creditsAfterFirst);
  });
});
