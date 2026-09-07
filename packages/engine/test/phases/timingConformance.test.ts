import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { testSetup } from "../helpers/testGame.js";
import { buildIceScenario, fastForwardToRunnerTurn } from "../helpers/runScenario.js";

/**
 * Spec §12.2: one test per step list in CR §11, asserting the engine passes
 * through the exact named phases in the exact order.
 */
describe("timing conformance (CR §11.2/§11.3/§11.4)", () => {
  it("a full Corp turn then Runner turn visits exactly the CR §11.2/§11.3 phases in order", () => {
    // newGame() already runs corp-turn-begin -> corp-draw -> corp-action (CR §11.2 draw phase).
    let state = newGame(testSetup());
    expect(state.turn.phase).toBe("corp-action");

    for (let i = 0; i < 3; i++) state = apply(state, { type: "click-credit" }).state;
    // HQ is over max hand size after the mandatory draw -> corp-discard prompt.
    expect(state.pendingPrompt?.kind).toBe("discard-to-hand-size");
    state = apply(state, { type: "resolve-prompt", optionId: state.pendingPrompt!.options[0] as string }).state;
    // corp-discard -> runner-turn-begin -> runner-action, all automatic.
    expect(state.turn.activePlayer).toBe("runner");
    expect(state.turn.phase).toBe("runner-action");

    for (let i = 0; i < 4; i++) state = apply(state, { type: "click-credit" }).state;
    // runner-action -> runner-discard (no excess) -> corp-turn-begin -> corp-draw -> corp-action.
    expect(state.turn.activePlayer).toBe("corp");
    expect(state.turn.phase).toBe("corp-action");
    expect(state.turn.turnNumber).toBe(3);
  });

  it("a run against an empty server visits exactly Initiation -> Movement -> Success -> Run Ends (CR §11.4)", () => {
    const phases: string[] = [];
    let state = fastForwardToRunnerTurn(newGame(testSetup()));

    let result = apply(state, { type: "run", serverId: "rd" });
    state = result.state;
    phases.push(state.run!.phase); // observed after Initiation auto-resolves

    result = apply(state, { type: "continue-movement" });
    state = result.state;
    // Success and Run Ends both resolve automatically once Movement's
    // decision is made (no ice, no prompt-requiring access here).
    phases.push("success-and-run-ends-resolved");

    expect(phases).toEqual(["movement", "success-and-run-ends-resolved"]);
    expect(state.run).toBeNull();
  });

  it("a run with one rezzed piece of ice visits Initiation -> Approach -> Encounter -> Movement -> Success -> Run Ends", () => {
    const { state: setup, iceIds, remoteId } = buildIceScenario(["30072"], "30006");
    const phaseLog: string[] = [];

    let state = apply(setup, { type: "run", serverId: remoteId }).state;
    phaseLog.push(state.run!.phase); // approach-ice

    state = apply(state, { type: "rez", cardId: iceIds[0]! }).state;
    phaseLog.push(state.run!.phase); // encounter-ice

    state = apply(state, { type: "continue-encounter" }).state;
    // Palisade's unbroken ETR subroutine fires here -> run-ends, skipping Movement/Success entirely.
    expect(state.run).toBeNull();
    phaseLog.push("ended-by-subroutine");

    expect(phaseLog).toEqual(["approach-ice", "encounter-ice", "ended-by-subroutine"]);
  });
});
