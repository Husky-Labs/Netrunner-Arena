import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { encounterBreakers } from "../../src/actions/explain.js";
import type { GameState } from "../../src/state/game.js";
import { buildIceScenario } from "../helpers/runScenario.js";

/** Encountering a rezzed Palisade (Barrier; strength 2, +2 protecting this remote) with one breaker installed and 20 credits. */
function encounter(breakerCode: string) {
  const { state, iceIds, breakerId, remoteId } = buildIceScenario(["30072"], breakerCode);
  let s = apply(state, { type: "run", serverId: remoteId }).state;
  s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
  return { state: s, breakerId, iceId: iceIds[0]! };
}

function withCredits(state: GameState, credits: number): GameState {
  return { ...state, runner: { ...state.runner, credits } };
}

describe("encounterBreakers", () => {
  it("lists a breaker that can boost its way to breaking, with its strength and cost", () => {
    const { state, breakerId, iceId } = encounter("30016"); // Marjanah: strength 1, 1c +1 strength, 2c break
    const status = encounterBreakers(state)!;
    expect(status).toMatchObject({ iceId, iceStrength: 4, unbrokenSubroutines: 1 });
    expect(status.breakers).toEqual([{ breakerId, strength: 1, worksOnThisIce: true, blockedReason: null, breakCreditCosts: [2] }]);
  });

  it("explains a breaker too weak to break and too poor to boost", () => {
    const { state } = encounter("30016");
    expect(encounterBreakers(withCredits(state, 0))!.breakers[0]!.blockedReason).toBe(
      "Strength 1, needs 4. Boosting costs 1c and you have 0c."
    );
  });

  it("explains a breaker strong enough to break but short on credits", () => {
    const setup = encounter("30016");
    let state = setup.state;
    for (let i = 0; i < 3; i++) state = apply(state, { type: "pump-strength", breakerId: setup.breakerId, abilityIndex: 0 }).state;
    expect(encounterBreakers(withCredits(state, 1))!.breakers[0]).toMatchObject({
      strength: 4,
      blockedReason: "Breaking costs 2c and you have 1c.",
    });
  });

  it("marks a breaker that doesn't break this kind of ice", () => {
    const { state } = encounter("30005"); // Buzzsaw: breaks Code Gates
    expect(encounterBreakers(state)!.breakers[0]).toMatchObject({ worksOnThisIce: false, blockedReason: "Only breaks Code Gate ice." });
  });

  it("is null outside an encounter", () => {
    const { state } = buildIceScenario(["30072"], "30016");
    expect(encounterBreakers(state)).toBeNull();
  });
});
