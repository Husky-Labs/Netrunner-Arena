import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { buildIceScenario } from "../helpers/runScenario.js";

describe("30047 Karunā", () => {
  it("deals 4 total net damage across both subroutines when left unbroken", () => {
    const { state, iceIds, remoteId } = buildIceScenario(["30047"], "30008");
    // Pad the grip so a flatline doesn't cut the damage short.
    let s = state;
    while (s.runner.grip.length < 6 && s.runner.clicks > 0) s = apply(s, { type: "click-draw" }).state;
    s = apply(s, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    const gripBefore = s.runner.grip.length;
    s = apply(s, { type: "continue-encounter" }).state;
    expect(gripBefore - s.runner.grip.length).toBe(4);
  });
});
