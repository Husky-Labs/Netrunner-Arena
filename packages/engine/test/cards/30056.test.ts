import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

describe("30056 Predictive Planogram", () => {
  it("lets the Corp choose 3 credits or 3 cards when the Runner is untagged", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30056");
    const played = apply(state, { type: "play", cardId });
    expect(played.error).toBeUndefined();
    expect((played.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual(["credits", "draw"]);

    const credits = apply(played.state, { type: "resolve-prompt", optionId: "credits" }).state;
    expect(credits.corp.credits).toBe(state.corp.credits + 3); // free to play (cost 0)
    expect(credits.corp.hq.length).toBe(state.corp.hq.length - 1);

    const draw = apply(played.state, { type: "resolve-prompt", optionId: "draw" }).state;
    expect(draw.corp.credits).toBe(state.corp.credits);
    expect(draw.corp.hq.length).toBe(state.corp.hq.length - 1 + 3);
  });

  it("also offers both when the Runner is tagged", () => {
    const base = newGame(testSetup());
    const tagged = { ...base, runner: { ...base.runner, tags: 1 } };
    const { state, cardId } = putInHand(tagged, "corp", "30056");
    const played = apply(state, { type: "play", cardId }).state;
    expect((played.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual(["both", "credits", "draw"]);

    const result = apply(played, { type: "resolve-prompt", optionId: "both" });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(state.corp.credits + 3);
    expect(result.state.corp.hq.length).toBe(state.corp.hq.length - 1 + 3);
  });
});
