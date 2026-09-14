import { getCard } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import type { GameState } from "../../src/state/game.js";
import type { InstanceId } from "../../src/state/ids.js";
import { moveCard } from "../../src/state/zones.js";
import { buildIceScenario } from "../helpers/runScenario.js";
import { installedId, putInHand } from "../helpers/testGame.js";

/** Encounters a rezzed Brân 1.0 outside a Palisade on a remote, with a Ping (ice) in HQ. */
function encounter() {
  const { state, iceIds, remoteId } = buildIceScenario(["30072", "30039"], "30008");
  let s = apply(state, { type: "run", serverId: remoteId }).state;
  s = apply(s, { type: "rez", cardId: iceIds[1]! }).state;
  const ping = putInHand(s, "corp", "30055");
  return { state: ping.state, iceId: iceIds[1]!, innerIceId: iceIds[0]!, remoteId, hqIceId: ping.cardId };
}

/** Breaks both "End the run" subroutines, leaving only the install. */
function breakEndTheRuns(state: GameState, iceId: InstanceId): GameState {
  let s = state;
  for (const index of [1, 2]) {
    const result = apply(s, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0, subroutineIndices: [index] });
    expect(result.error).toBeUndefined();
    s = result.state;
  }
  return s;
}

function optionIds(state: GameState): string[] {
  return ((state.pendingPrompt?.options ?? []) as { id: string }[]).map((o) => o.id);
}

describe("30039 Brân 1.0", () => {
  it("the Runner can break its own subroutines by spending a click", () => {
    const { state, iceId } = encounter();
    const clicksBefore = state.runner.clicks;
    const result = apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.clicks).toBe(clicksBefore - 1);
  });

  it("ends the run when left fully unbroken, after the Corp declines to install", () => {
    const { state, hqIceId } = encounter();
    const continued = apply(state, { type: "continue-encounter" });
    expect(continued.error).toBeUndefined();
    expect(continued.state.pendingPrompt?.kind).toBe("choose-card-subroutine");
    const result = apply(continued.state, { type: "resolve-prompt", optionId: "done" });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[hqIceId]!.zone.kind).toBe("hq");
    expect(result.state.run).toBeNull();
  });

  it("breaking one subroutine still leaves the run ended by the other unbroken ETR", () => {
    const { state, iceId } = encounter();
    let s = apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0 }).state; // breaks sub #0 (the install one)
    s = apply(s, { type: "continue-encounter" }).state;
    expect(s.run).toBeNull(); // subs #1/#2 (both End the run) are still unbroken
  });

  it("offers a separate break for each subroutine, and breaks the one chosen", () => {
    const { state, iceId } = encounter();
    const breaks = legalActions(state, "runner").filter((a) => a.type === "break-subroutines" && a.breakerId === iceId);
    expect(breaks.map((a) => (a.type === "break-subroutines" ? a.subroutineIndices : null))).toEqual([[0], [1], [2]]);

    const result = apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0, subroutineIndices: [1] });
    expect(result.error).toBeUndefined();
    expect(result.state.run?.brokenSubroutines[iceId]).toEqual([1]);
  });

  it("rejects a break naming a subroutine it can't take", () => {
    const { state, iceId } = encounter();
    expect(apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0, subroutineIndices: [0, 1] }).error).toBeDefined();
    expect(apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0, subroutineIndices: [5] }).error).toBeDefined();
  });

  it("offers the Corp only ice from HQ and Archives, and Done", () => {
    const { state, hqIceId } = encounter();
    const agenda = putInHand(state, "corp", "30036");
    const archived = putInHand(agenda.state, "corp", "30074");
    const s = apply(moveCard(archived.state, archived.cardId, { kind: "archives", faceup: true }), { type: "continue-encounter" }).state;
    expect(s.pendingPrompt?.kind).toBe("choose-card-subroutine");
    expect(s.pendingPrompt?.player).toBe("corp");
    const ids = optionIds(s);
    expect(ids).toEqual(expect.arrayContaining([hqIceId, archived.cardId, "done"]));
    expect(ids).not.toContain(agenda.cardId);
    for (const id of ids.filter((i) => i !== "done")) expect(getCard(s.cards[id as InstanceId]!.code).typeCode).toBe("ice");
  });

  it("installs ice from HQ directly inward of Brân, ignoring costs, and the run meets it after Brân", () => {
    const { state, iceId, innerIceId, remoteId, hqIceId } = encounter();
    const asked = apply(breakEndTheRuns(state, iceId), { type: "continue-encounter" }).state;
    const credits = asked.corp.credits;
    const result = apply(asked, { type: "resolve-prompt", optionId: hqIceId });
    expect(result.error).toBeUndefined();
    const installedIce = installedId(result);
    expect(result.state.corp.servers[remoteId]!.ice).toEqual([innerIceId, installedIce, iceId]);
    expect(result.state.cards[installedIce]!.rezzed).toBe(false);
    expect(result.state.corp.credits).toBe(credits); // no install tax for the 2 ice already there
    // The run is still at Brân...
    expect(result.state.run?.phase).toBe("movement");
    expect(result.state.run?.approachIndex).toBe(2);
    // ...and approaches the new ice next.
    const moved = apply(result.state, { type: "continue-movement" }).state;
    expect(moved.run?.phase).toBe("approach-ice");
    expect(moved.corp.servers[remoteId]!.ice[moved.run!.approachIndex]).toBe(installedIce);
  });

  it("installs ice from Archives directly inward of Brân", () => {
    const { state, iceId, innerIceId, remoteId } = encounter();
    const trashed = putInHand(state, "corp", "30074");
    const s = moveCard(trashed.state, trashed.cardId, { kind: "archives", faceup: false });
    const asked = apply(breakEndTheRuns(s, iceId), { type: "continue-encounter" }).state;
    const result = apply(asked, { type: "resolve-prompt", optionId: trashed.cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.servers[remoteId]!.ice).toEqual([innerIceId, installedId(result), iceId]);
    expect(result.state.corp.archivesFaceDown).not.toContain(trashed.cardId);
    expect(result.state.run?.approachIndex).toBe(2);
  });
});
