import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30029 Overclock", () => {
  it("gains 5 credits then offers a choice of server to run", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30029");
    const creditsBefore = state.runner.credits;
    const played = apply(state, { type: "play", cardId });
    expect(played.error).toBeUndefined();
    // Cost 1 to play, then +5 from the effect.
    expect(played.state.runner.credits).toBe(creditsBefore - 1 + 5);
    expect(played.state.pendingPrompt?.kind).toBe("effect-choice");
    const options = played.state.pendingPrompt!.options as { id: string }[];
    expect(options.length).toBeGreaterThan(0);
  });

  it("runs the chosen server", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30029");
    const played = apply(state, { type: "play", cardId }).state;
    const options = played.pendingPrompt!.options as { id: string }[];
    const target = options[0]!.id;
    const s = apply(played, { type: "resolve-prompt", optionId: target }).state;
    expect(s.run?.attackedServer).toBe(target);
  });
});
