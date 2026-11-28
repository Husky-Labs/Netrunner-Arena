import { describe, expect, it } from "vitest";
import { JACK_IN_HANDOFF_MS, JACK_IN_REDUCED_HANDOFF_MS, jackInHandoffMs } from "./jackIn";

describe("jackInHandoffMs", () => {
  it("waits out the full sequence normally", () => {
    expect(jackInHandoffMs(false)).toBe(JACK_IN_HANDOFF_MS);
  });

  it("cuts the wait short when motion is reduced", () => {
    expect(jackInHandoffMs(true)).toBe(JACK_IN_REDUCED_HANDOFF_MS);
    // The point of the reduced path: never make someone who turned animation
    // off wait longer than someone who left it on.
    expect(JACK_IN_REDUCED_HANDOFF_MS).toBeLessThan(JACK_IN_HANDOFF_MS);
  });

  it("still starts the game — neither path waits forever or not at all", () => {
    for (const reduce of [true, false]) {
      expect(jackInHandoffMs(reduce)).toBeGreaterThan(0);
      expect(jackInHandoffMs(reduce)).toBeLessThan(3000);
    }
  });
});
