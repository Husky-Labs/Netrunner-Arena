import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { moveCard } from "../../src/state/zones.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { buildIceScenario, fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("30004 Botulus", () => {
  it("must be installed hosted on a piece of ice, gaining 1 virus counter on install", () => {
    const { state, iceIds } = buildIceScenario(["30072"], "30006"); // any ice will do as a host
    const iceId = iceIds[0]!;
    const { state: withCard, cardId } = putInHand(state, "runner", "30004");
    const result = apply(withCard, { type: "click-install", cardId, hostTarget: iceId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.hostedOn).toBe(iceId);
    expect(result.state.cards[iceId]!.hosted).toContain(cardId);
    expect(result.state.cards[cardId]!.counters.virus).toBe(1);
    expect(result.state.runner.rig.programs).toContain(cardId); // still "installed" for MU/legality purposes
  });

  it("cannot be installed without a host target", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30004");
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeDefined();
  });

  it("is trashed when its host ice is uninstalled", () => {
    const { state, iceIds } = buildIceScenario(["30072"], "30006");
    const iceId = iceIds[0]!;
    const { state: withCard, cardId } = putInHand(state, "runner", "30004");
    const installed = apply(withCard, { type: "click-install", cardId, hostTarget: iceId }).state;
    // Directly trash the host ice (simulating some other effect) to test the cascade.
    const trashed = moveCard(installed, iceId, { kind: "archives", faceup: true });
    expect(trashed.cards[cardId]!.zone.kind).toBe("heap");
    expect(trashed.runner.rig.programs).not.toContain(cardId);
  });
});
