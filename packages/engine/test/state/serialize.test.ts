import { describe, expect, it } from "vitest";
import { newGame } from "../../src/state/game.js";
import { deserialize, serialize } from "../../src/state/serialize.js";
import { testSetup } from "../helpers/testGame.js";

describe("serialize/deserialize (spec §3.4, §12.4)", () => {
  it("round-trips to a deep-equal state", () => {
    const state = newGame(testSetup());
    const roundTripped = deserialize(serialize(state));
    expect(roundTripped).toEqual(state);
  });

  it("serialize -> deserialize -> serialize is stable (byte-identical)", () => {
    const state = newGame(testSetup());
    const once = serialize(state);
    const twice = serialize(deserialize(once));
    expect(twice).toBe(once);
  });

  it("rejects a payload from a different schema version", () => {
    const state = newGame(testSetup());
    const tampered = serialize({ ...state, version: 999 });
    expect(() => deserialize(tampered)).toThrow(/version/);
  });
});
