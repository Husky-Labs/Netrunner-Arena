import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { fireTriggers } from "../../src/effects/triggers.js";
import { testSetup } from "../helpers/testGame.js";

function withNBN() {
  const setup = testSetup();
  return { ...setup, corp: { ...setup.corp, identityCode: asCardCode("30051") } };
}

describe("30051 NBN: Reality Plus", () => {
  it("lets the Corp choose 2 credits or 2 cards the first time the Runner is tagged each turn", () => {
    const state = newGame(withNBN());
    const tagged = fireTriggers(state, [{ kind: "tagged", amount: 1 }]).state;
    expect(tagged.pendingPrompt?.kind).toBe("effect-choice");
    expect((tagged.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual(["credits", "draw"]);

    const credits = apply(tagged, { type: "resolve-prompt", optionId: "credits" }).state;
    expect(credits.corp.credits).toBe(state.corp.credits + 2);
    const draw = apply(tagged, { type: "resolve-prompt", optionId: "draw" }).state;
    expect(draw.corp.hq.length).toBe(state.corp.hq.length + 2);
  });

  it("does not trigger a second time in the same turn", () => {
    const state = newGame(withNBN());
    const first = fireTriggers(state, [{ kind: "tagged", amount: 1 }]).state;
    const answered = apply(first, { type: "resolve-prompt", optionId: "credits" }).state;
    const second = fireTriggers(answered, [{ kind: "tagged", amount: 1 }]);
    expect(second.state.pendingPrompt).toBeNull();
    expect(second.state.corp.credits).toBe(answered.corp.credits);
  });
});
