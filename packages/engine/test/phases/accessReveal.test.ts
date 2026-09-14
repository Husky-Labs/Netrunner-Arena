import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { view } from "../../src/state/view.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";
import { putOnTopOfRD, testSetup } from "../helpers/testGame.js";

describe("accessed event", () => {
  it("names the accessed card even after it goes back to R&D, where the Runner's view hides it", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    // Hedge Fund: an operation, so no trash cost and no steal — nothing to decide.
    const { state, cardId } = putOnTopOfRD(base, "30075");
    const run = apply(state, { type: "run", serverId: "rd" });
    if (run.error) throw new Error(run.error.message);
    // No ice, so the run waits in Movement for the Runner to continue to the server.
    const result = apply(run.state, { type: "continue-movement" });
    if (result.error) throw new Error(result.error.message);

    expect(result.events.find((e) => e.kind === "accessed")).toMatchObject({ cardId, code: "30075" });
    expect(result.events.find((e) => e.kind === "run-complete")).toMatchObject({ successful: true, accessCount: 1 });
    // To the Runner it's the top card of R&D again, unnamed, and not under the id the event used.
    const runnerView = view(result.state, "runner");
    expect(runnerView.cards[cardId]).toBeUndefined();
    expect(runnerView.corp.rd[0]).toBe("rd-0");
    expect(runnerView.cards[runnerView.corp.rd[0]!]!.code).toBeNull();
  });
});
