import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { allocateInstanceId } from "../../src/state/ids.js";
import { newCardInstance } from "../../src/state/card.js";
import { buildIceScenario } from "../helpers/runScenario.js";

describe("30046 Diviner", () => {
  it("deals 1 net damage when left unbroken", () => {
    const { state, iceIds, remoteId } = buildIceScenario(["30046"], "30008");
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    const gripBefore = s.runner.grip.length;
    s = apply(s, { type: "continue-encounter" }).state;
    expect(gripBefore - s.runner.grip.length).toBe(1);
  });

  it("ends the run when the (only possible) trashed card has an odd printed cost", () => {
    const { state, iceIds, remoteId } = buildIceScenario(["30046"], "30008");
    // Force the grip to contain only Leech copies (cost 1, odd) so the
    // random damage trash is deterministic without depending on deck order.
    let seq = state.nextInstanceSeq;
    const cards = { ...state.cards };
    const grip = state.runner.grip.map(() => {
      const allocated = allocateInstanceId(seq);
      seq = allocated.nextSeq;
      cards[allocated.id] = newCardInstance(allocated.id, asCardCode("30008"), { kind: "grip" });
      return allocated.id;
    });
    let s = { ...state, nextInstanceSeq: seq, cards, runner: { ...state.runner, grip } };

    s = apply(s, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    s = apply(s, { type: "continue-encounter" }).state;
    expect(s.run).toBeNull();
  });
});
