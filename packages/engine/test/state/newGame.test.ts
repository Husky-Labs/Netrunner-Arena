import { describe, expect, it } from "vitest";
import { newGame } from "../../src/state/game.js";
import { BASE_MEMORY_UNITS, STARTING_CREDITS } from "../../src/state/player.js";
import { testSetup } from "../helpers/testGame.js";

describe("newGame (CR §1.6 setup)", () => {
  it("gives each player 5 starting credits", () => {
    const state = newGame(testSetup());
    expect(state.corp.credits).toBe(STARTING_CREDITS);
    expect(state.runner.credits).toBe(STARTING_CREDITS);
  });

  it("deals a 5-card opening hand, then the Corp's mandatory draw runs automatically", () => {
    // newGame() runs the system phases forward to the first decision point
    // (CR §5.6.1: draw phase is automatic) — so HQ already has the extra card.
    const state = newGame(testSetup());
    expect(state.corp.hq.length).toBe(6);
    expect(state.runner.grip.length).toBe(5);
    expect(state.turn.phase).toBe("corp-action");
  });

  it("puts the remaining deck into R&D / the Stack", () => {
    const state = newGame(testSetup({}, 40));
    expect(state.corp.rd.length).toBe(34);
    expect(state.runner.stack.length).toBe(35);
  });

  it("starts the Corp's turn first, turn 1", () => {
    const state = newGame(testSetup());
    expect(state.turn.activePlayer).toBe("corp");
    expect(state.turn.turnNumber).toBe(1);
  });

  it("gives the Corp their 3 clicks and the Runner base memory units, no tags/damage yet", () => {
    const state = newGame(testSetup());
    expect(state.runner.memoryUnits.available).toBe(BASE_MEMORY_UNITS);
    expect(state.runner.memoryUnits.used).toBe(0);
    expect(state.corp.clicks).toBe(3);
    expect(state.runner.clicks).toBe(0);
    expect(state.corp.tags).toBe(0);
    expect(state.runner.tags).toBe(0);
    expect(state.runner.coreDamage).toBe(0);
  });

  it("places identities as their own instances, distinct from deck cards", () => {
    const state = newGame(testSetup());
    const corpIdentity = state.cards[state.corp.identity]!;
    const runnerIdentity = state.cards[state.runner.identity]!;
    expect(corpIdentity.code).toBe("30077");
    expect(runnerIdentity.code).toBe("30076");
    expect(corpIdentity.zone).toEqual({ kind: "identity", side: "corp" });
    expect(runnerIdentity.zone).toEqual({ kind: "identity", side: "runner" });
  });

  it("creates exactly the three central servers, empty, with no remotes", () => {
    const state = newGame(testSetup());
    expect(Object.keys(state.corp.servers).sort()).toEqual(["archives", "hq", "rd"]);
    for (const server of Object.values(state.corp.servers)) {
      expect(server.ice).toEqual([]);
      expect(server.root).toEqual([]);
    }
  });

  it("is deterministic: same seed and setup produce byte-identical starting states", () => {
    const setup = testSetup();
    const a = newGame(setup);
    const b = newGame(setup);
    expect(a).toEqual(b);
  });

  it("a different seed produces a different opening hand", () => {
    // Instance ids are allocation-order tokens, not identity-bearing (spec
    // §5.2), so compare the actual card codes dealt, not the id arrays.
    const a = newGame(testSetup({ seed: 1 }));
    const b = newGame(testSetup({ seed: 2 }));
    const codesA = a.corp.hq.map((id) => a.cards[id]!.code);
    const codesB = b.corp.hq.map((id) => b.cards[id]!.code);
    expect(codesA).not.toEqual(codesB);
  });

  it("mulligan reshuffles and redraws a fresh opening hand", () => {
    const noMulligan = newGame(testSetup({ seed: 42, mulligan: { corp: false, runner: false } }));
    const withMulligan = newGame(testSetup({ seed: 42, mulligan: { corp: true, runner: false } }));
    expect(withMulligan.corp.hq.length).toBe(6);
    // Same seed + a mulligan almost certainly reshuffles to a different hand/order.
    expect(withMulligan.corp.hq).not.toEqual(noMulligan.corp.hq);
    // Mulliganing one side must not affect the other's cards.
    expect(withMulligan.runner.grip).toEqual(noMulligan.runner.grip);
  });
});
