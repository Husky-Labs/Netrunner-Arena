import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

function clickThrough(state: ReturnType<typeof newGame>, side: "corp" | "runner"): ReturnType<typeof newGame> {
  let s = state;
  while (s.turn.activePlayer === side) {
    if (s.pendingPrompt) {
      s = apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state;
      continue;
    }
    const result = apply(s, { type: "click-credit" });
    if (result.error) throw new Error(result.error.message);
    s = result.state;
  }
  return s;
}

function toCorpTurnAfterRunnerRuns(): ReturnType<typeof newGame> {
  let state = newGame(testSetup());
  state = clickThrough(state, "corp"); // Turn 1 (Corp) -> Turn 2 (Runner)
  state = apply(state, { type: "run", serverId: "rd" }).state;
  state = apply(state, { type: "continue-movement" }).state;
  state = clickThrough(state, "runner"); // Turn 2 (Runner) -> Turn 3 (Corp)
  return state; // the Runner's *last* turn had a successful run
}

describe("30057 Public Trail", () => {
  it("can be played after a successful run during the Runner's last turn", () => {
    const state = toCorpTurnAfterRunnerRuns();
    expect(state.runner.madeSuccessfulRunLastTurn).toBe(true);
    const { state: withCard, cardId } = putInHand(state, "corp", "30057");
    const rich = { ...withCard, corp: { ...withCard.corp, credits: 20 } };
    const result = apply(rich, { type: "play", cardId });
    expect(result.error).toBeUndefined();
  });

  it("cannot be played without a successful run during the Runner's last turn", () => {
    const state = newGame(testSetup());
    const { state: withCard, cardId } = putInHand(state, "corp", "30057");
    const rich = { ...withCard, corp: { ...withCard.corp, credits: 20 } };
    const result = apply(rich, { type: "play", cardId });
    expect(result.error).toBeDefined();
  });

  it("gives a tag unless the Runner pays 8 credits", () => {
    const state = toCorpTurnAfterRunnerRuns();
    const { state: withCard, cardId } = putInHand(state, "corp", "30057");
    const rich = { ...withCard, corp: { ...withCard.corp, credits: 20 } };
    const result = apply(rich, { type: "play", cardId });
    expect(result.state.pendingPrompt?.kind).toBe("effect-choice");
    const options = result.state.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["pay", "take-tag"]);
  });
});
