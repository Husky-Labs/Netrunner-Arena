import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { putInHand } from "../helpers/testGame.js";
import { buildIceScenario } from "../helpers/runScenario.js";

describe("30012 Tread Lightly", () => {
  it("increases the rez cost of ice by 3 credits for the duration of the run it starts", () => {
    const { state, iceIds, remoteId } = buildIceScenario(["30073"], "30008"); // Tithe (cost 1) + Leech
    const rich = { ...state, runner: { ...state.runner, credits: 20 } };
    const { state: withCard, cardId } = putInHand(rich, "runner", "30012");
    const played = apply(withCard, { type: "play", cardId });
    expect(played.error).toBeUndefined();
    let s = apply(played.state, { type: "resolve-prompt", optionId: remoteId }).state;
    const creditsBefore = s.corp.credits;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    expect(creditsBefore - s.corp.credits).toBe(4); // 1 printed + 3 from Tread Lightly
  });

  it("does not affect rez cost outside of the run it started", () => {
    const { state, iceIds, remoteId } = buildIceScenario(["30073"], "30008");
    const s = apply(state, { type: "run", serverId: remoteId }).state;
    const creditsBefore = s.corp.credits;
    const rezzed = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    expect(creditsBefore - rezzed.corp.credits).toBe(1); // printed cost only
  });
});
