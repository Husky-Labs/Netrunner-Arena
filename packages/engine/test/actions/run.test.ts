import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { testSetup } from "../helpers/testGame.js";
import { buildIceScenario, fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("runs against an empty server (CR §11.4, no ice)", () => {
  it("goes Initiation -> Movement (jack-out window) -> Success -> breach -> run-ends", () => {
    let state = fastForwardToRunnerTurn(newGame(testSetup()));
    expect(state.turn.activePlayer).toBe("runner");
    const result = apply(state, { type: "run", serverId: "rd" });
    expect(result.error).toBeUndefined();
    state = result.state;
    // No ice: Initiation sends us straight to Movement's jack-out window.
    expect(state.run?.phase).toBe("movement");

    const declined = apply(state, { type: "continue-movement" });
    expect(declined.error).toBeUndefined();
    state = declined.state;
    // Breach of R&D with no scripted cards resolves synchronously (no
    // agenda/trash-cost decision needed for a plain card) straight through
    // run-ends, back to the Runner's action phase.
    expect(state.run).toBeNull();
    expect(state.turn.activePlayer).toBe("runner");
    expect(state.turn.phase).toBe("runner-action");
  });

  it("jacking out in Movement ends the run unsuccessfully before reaching the server", () => {
    let state = fastForwardToRunnerTurn(newGame(testSetup()));
    const rdSizeBefore = state.corp.rd.length;
    state = apply(state, { type: "run", serverId: "rd" }).state;
    expect(state.run?.phase).toBe("movement");
    state = apply(state, { type: "jack-out" }).state;
    expect(state.run).toBeNull();
    // Nothing was accessed.
    expect(state.corp.rd.length).toBe(rdSizeBefore);
  });
});

describe("two-ice scenario (M4 exit test): break one, ended by the other", () => {
  it("breaks the outer Barrier, then is ended by the unbroken inner Barrier's ETR subroutine", () => {
    // Palisade (innermost) installed first, Ping installed second -> outermost.
    const { state: setup, iceIds, breakerId, remoteId } = buildIceScenario(["30072", "30055"], "30006");
    const [palisadeId, pingId] = iceIds;

    let state = apply(setup, { type: "run", serverId: remoteId }).state;
    // --- Approach Ping (outermost) ---
    expect(state.run?.phase).toBe("approach-ice");
    let rezzed = apply(state, { type: "rez", cardId: pingId! });
    expect(rezzed.error).toBeUndefined();
    state = rezzed.state;
    expect(state.run?.phase).toBe("encounter-ice");

    // Break Ping's subroutine with Cleaver.
    const broken = apply(state, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(broken.error).toBeUndefined();
    state = broken.state;
    let continued = apply(state, { type: "continue-encounter" });
    expect(continued.error).toBeUndefined();
    state = continued.state;
    // Ping's ETR did not fire — the run is still alive, now in Movement.
    expect(state.run).not.toBeNull();
    expect(state.run?.phase).toBe("movement");

    state = apply(state, { type: "continue-movement" }).state;

    // --- Approach Palisade (innermost) ---
    expect(state.run?.phase).toBe("approach-ice");
    rezzed = apply(state, { type: "rez", cardId: palisadeId! });
    expect(rezzed.error).toBeUndefined();
    state = rezzed.state;
    expect(state.run?.phase).toBe("encounter-ice");

    // Do NOT break Palisade's subroutine this time.
    continued = apply(state, { type: "continue-encounter" });
    expect(continued.error).toBeUndefined();
    state = continued.state;

    // The unbroken "End the run" subroutine fired: the run is over, and it
    // never reached Success/breach.
    expect(state.run).toBeNull();
    expect(state.turn.activePlayer).toBe("runner");
    expect(state.turn.phase).toBe("runner-action");
  });
});
