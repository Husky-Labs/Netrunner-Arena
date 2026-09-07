import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { testSetup } from "../helpers/testGame.js";

function withJinteki() {
  const setup = testSetup();
  return { ...setup, corp: { ...setup.corp, identityCode: asCardCode("30043") } };
}

describe("30043 Jinteki: Restoring Humanity", () => {
  it("gains 1 credit at the end of the discard phase when Archives has a facedown card", () => {
    let state = newGame(withJinteki());
    // Force a facedown Archives card directly (simulating an earlier discard/trash).
    const someCardId = state.corp.rd[0]!;
    state = {
      ...state,
      cards: { ...state.cards, [someCardId]: { ...state.cards[someCardId]!, zone: { kind: "archives", faceup: false }, facedown: true } },
      corp: { ...state.corp, rd: state.corp.rd.filter((id) => id !== someCardId), archivesFaceDown: [someCardId] },
    };
    const creditsBefore = state.corp.credits;
    for (let i = 0; i < 3; i++) state = apply(state, { type: "click-credit" }).state;
    if (state.pendingPrompt) state = apply(state, { type: "resolve-prompt", optionId: state.pendingPrompt.options[0] as string }).state;
    expect(state.turn.activePlayer).toBe("runner");
    expect(state.corp.credits).toBe(creditsBefore + 3 + 1); // 3 clicked credits + Jinteki's 1
  });

  it("gains nothing when Archives has no facedown card", () => {
    let state = newGame(withJinteki());
    expect(state.corp.archivesFaceDown.length).toBe(0);
    // Trim HQ back to the max hand size first so the discard step itself
    // doesn't put a (facedown) card into Archives and confound the test.
    const [, ...restHq] = state.corp.hq;
    state = { ...state, corp: { ...state.corp, hq: restHq } };
    expect(state.corp.hq.length).toBe(5);

    const creditsBefore = state.corp.credits;
    for (let i = 0; i < 3; i++) state = apply(state, { type: "click-credit" }).state;
    expect(state.pendingPrompt).toBeNull();
    expect(state.corp.archivesFaceDown.length).toBe(0);
    expect(state.corp.credits).toBe(creditsBefore + 3);
  });
});
