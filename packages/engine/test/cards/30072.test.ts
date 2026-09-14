import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { effectiveStrength } from "../../src/phases/run.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { buildIceScenario } from "../helpers/runScenario.js";

describe("30072 Palisade", () => {
  it("gets +2 strength while protecting a remote server", () => {
    const { state, iceIds } = buildIceScenario(["30072"], "30008");
    expect(effectiveStrength(state, iceIds[0]!)).toBe(4); // printed 2 + 2
  });

  it("stays at printed strength when protecting a central server", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    const placed = putInHand(state, "corp", "30072");
    const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { serverId: "hq" } });
    if (installed.error) throw new Error(installed.error.message);
    expect(effectiveStrength(installed.state, installedId(installed))).toBe(2); // printed strength only
  });

  it("ends the run when left unbroken", () => {
    const { state, iceIds, remoteId } = buildIceScenario(["30072"], "30008");
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    s = apply(s, { type: "continue-encounter" }).state;
    expect(s.run).toBeNull();
  });
});
