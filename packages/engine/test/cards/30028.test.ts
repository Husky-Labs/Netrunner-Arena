import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function play() {
  const base = fastForwardToRunnerTurn(newGame(testSetup()));
  const { state, cardId } = putInHand(base, "runner", "30028");
  const played = apply(state, { type: "play", cardId });
  if (played.error) throw new Error(played.error.message);
  return { state: played.state, playEvents: played.events };
}

describe("30028 Jailbreak", () => {
  it("offers a choice between HQ and R&D", () => {
    const { state } = play();
    expect(state.pendingPrompt?.kind).toBe("effect-choice");
    const options = state.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["hq", "rd"]);
  });

  it("draws 1 card and accesses 1 additional card on a successful run", () => {
    const { state } = play();
    const gripBefore = state.runner.grip.length;
    let s = apply(state, { type: "resolve-prompt", optionId: "rd" }).state;
    const finalResult = apply(s, { type: "continue-movement" });
    s = finalResult.state;
    expect(s.runner.grip.length).toBe(gripBefore + 1); // drew 1 (Jailbreak itself already left the grip when played)
    expect(finalResult.events.filter((e) => e.kind === "accessed").length).toBe(2); // 1 base + 1 bonus
  });
});
