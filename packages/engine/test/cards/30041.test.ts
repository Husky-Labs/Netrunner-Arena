import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import type { InstanceId } from "../../src/state/ids.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

describe("30041 Sprint", () => {
  it("draws 3 cards and shuffles the 2 HQ cards the Corp chooses into R&D", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30041");
    const hqBefore = state.corp.hq.length;
    const rdBefore = state.corp.rd.length;
    let s = apply(state, { type: "play", cardId }).state;

    const chosen: InstanceId[] = [];
    for (let i = 0; i < 2; i++) {
      expect(s.pendingPrompt?.kind).toBe("choose-card");
      const ids = (s.pendingPrompt!.options as readonly { id: string }[]).map((o) => o.id as InstanceId);
      expect(ids).not.toContain(cardId); // Sprint itself is never an option
      expect(ids).not.toContain("done"); // exactly 2, no stopping early
      chosen.push(ids[0]!);
      s = apply(s, { type: "resolve-prompt", optionId: ids[0]! }).state;
    }
    expect(s.pendingPrompt).toBeNull();
    // HQ: -1 (Sprint played) + 3 (drawn in) - 2 (shuffled back out to R&D).
    expect(s.corp.hq.length).toBe(hqBefore - 1 + 3 - 2);
    // R&D: -3 (drawn out) + 2 (shuffled back in).
    expect(s.corp.rd.length).toBe(rdBefore - 3 + 2);
    expect(s.corp.rd).toEqual(expect.arrayContaining(chosen));
  });

  it("is free to play (cost 0)", () => {
    const base = newGame(testSetup());
    const poor = { ...base, corp: { ...base.corp, credits: 0 } };
    const { state, cardId } = putInHand(poor, "corp", "30041");
    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
  });
});
