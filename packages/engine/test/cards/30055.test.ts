import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { buildIceScenario } from "../helpers/runScenario.js";

describe("30055 Ping", () => {
  it("gives the Runner 1 tag when rezzed during a run against its server", () => {
    const { state, iceIds, remoteId } = buildIceScenario(["30055"], "30008");
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    const tagsBefore = s.runner.tags;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    expect(s.runner.tags).toBe(tagsBefore + 1);
  });

  it("ends the run when its subroutine is left unbroken", () => {
    const { state, iceIds, remoteId } = buildIceScenario(["30055"], "30008");
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    s = apply(s, { type: "continue-encounter" }).state;
    expect(s.run).toBeNull();
  });
});
