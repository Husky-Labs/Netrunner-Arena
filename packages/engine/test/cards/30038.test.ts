import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import type { GameState } from "../../src/state/game.js";
import type { InstanceId } from "../../src/state/ids.js";
import { moveCard } from "../../src/state/zones.js";
import { buildIceScenario } from "../helpers/runScenario.js";
import { installedId, putInHand } from "../helpers/testGame.js";

/** Encounters a rezzed Ansel 1.0 protecting a remote, with a Nico Campaign (asset) in HQ. */
function encounter() {
  // Use a program with no useful breakAbility against Ansel — the Runner
  // must rely on Ansel's own bioroid self-break instead.
  const { state, iceIds, remoteId } = buildIceScenario(["30038"], "30008");
  let s = apply(state, { type: "run", serverId: remoteId }).state;
  s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
  const asset = putInHand(s, "corp", "30037");
  return { state: asset.state, iceId: iceIds[0]!, remoteId, assetId: asset.cardId };
}

/** Breaks the first subroutine and lets the rest resolve, which stops at the "may install" choice. */
function reachInstall(state: GameState, iceId: InstanceId): GameState {
  const broken = apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0 }).state;
  return apply(broken, { type: "continue-encounter" }).state;
}

function options(state: GameState): { id: string; label: string }[] {
  return (state.pendingPrompt?.options ?? []) as { id: string; label: string }[];
}

describe("30038 Ansel 1.0", () => {
  it("the Runner can break its own subroutines by spending a click, without any installed icebreaker", () => {
    const { state, iceId } = encounter();
    const clicksBefore = state.runner.clicks;
    const result = apply(state, { type: "break-subroutines", breakerId: iceId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.clicks).toBe(clicksBefore - 1);
    expect(result.state.run?.brokenSubroutines[iceId]).toContain(0);
  });

  it("cannot be used by a card that is not the ice currently being encountered", () => {
    const { state } = encounter();
    const breakerId = state.runner.rig.programs[0]!; // Leech, not Ansel
    const result = apply(state, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(result.error).toBeDefined();
  });

  it("lets the Corp choose the installed Runner card its first subroutine trashes, then resolves the rest", () => {
    const { state } = encounter();
    const leechId = state.runner.rig.programs[0]!;
    const continued = apply(state, { type: "continue-encounter" });
    expect(continued.error).toBeUndefined();
    expect(continued.state.pendingPrompt?.kind).toBe("choose-card-subroutine");
    expect(continued.state.pendingPrompt?.player).toBe("corp");
    expect(options(continued.state).map((o) => o.id)).toEqual([leechId]);

    const resolved = apply(continued.state, { type: "resolve-prompt", optionId: leechId });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.runner.heap).toContain(leechId);
    // The second subroutine asks next; once declined, the third still resolves.
    expect(resolved.state.pendingPrompt?.kind).toBe("choose-card-subroutine");
    const declined = apply(resolved.state, { type: "resolve-prompt", optionId: "done" });
    expect(declined.state.run?.cannotStealOrTrashThisRun).toBe(true);
    expect(declined.state.run?.phase).toBe("movement");
  });

  it("prevents stealing or trashing Corp cards for the rest of the run when its third subroutine resolves", () => {
    const { state, iceId } = encounter();
    const s = apply(reachInstall(state, iceId), { type: "resolve-prompt", optionId: "done" }).state;
    expect(s.run?.cannotStealOrTrashThisRun).toBe(true);
  });

  it("offers the Corp the installable cards in HQ and Archives, and Done", () => {
    const { state, iceId, assetId } = encounter();
    const operation = putInHand(state, "corp", "30075");
    const archived = putInHand(operation.state, "corp", "30072");
    const s = reachInstall(moveCard(archived.state, archived.cardId, { kind: "archives", faceup: true }), iceId);
    expect(s.pendingPrompt?.kind).toBe("choose-card-subroutine");
    expect(s.pendingPrompt?.player).toBe("corp");
    const ids = options(s).map((o) => o.id);
    expect(ids).toEqual(expect.arrayContaining([assetId, archived.cardId, "done"]));
    expect(ids).not.toContain(operation.cardId); // an operation can't be installed
  });

  it("installs a card from HQ where the Corp chooses, then resolves the last subroutine", () => {
    const { state, iceId, remoteId, assetId } = encounter();
    let s = reachInstall(state, iceId);
    s = apply(s, { type: "resolve-prompt", optionId: assetId }).state;
    expect(s.pendingPrompt?.kind).toBe("effect-choice-subroutine");
    // An asset goes in a remote's root: the one Ansel protects (its root is empty) or a new one.
    expect(options(s).map((o) => o.id).sort()).toEqual([remoteId, "new-remote"].sort());

    const credits = s.corp.credits;
    const result = apply(s, { type: "resolve-prompt", optionId: "new-remote" });
    expect(result.error).toBeUndefined();
    const card = result.state.cards[installedId(result)]!;
    expect(card.zone.kind).toBe("server-root");
    expect(card.zone.kind === "server-root" && card.zone.serverId).not.toBe(remoteId);
    expect(card.rezzed).toBe(false);
    expect(result.state.corp.hq).not.toContain(assetId);
    expect(result.state.corp.credits).toBe(credits);
    expect(result.state.run?.cannotStealOrTrashThisRun).toBe(true);
    expect(result.state.run?.phase).toBe("movement");
  });

  it("installs ice from Archives, paying the install cost, without moving the run", () => {
    const { state, iceId, remoteId } = encounter();
    const ice = putInHand(state, "corp", "30072");
    let s = reachInstall(moveCard(ice.state, ice.cardId, { kind: "archives", faceup: false }), iceId);
    s = apply(s, { type: "resolve-prompt", optionId: ice.cardId }).state;
    // Ice can protect any server, or a new remote.
    expect(options(s).map((o) => o.id).sort()).toEqual(["archives", "hq", "new-remote", "rd", remoteId].sort());
    expect(options(s).find((o) => o.id === remoteId)?.label).toBe("Install in Remote 1 (1c)");

    const credits = s.corp.credits;
    const placed = apply(s, { type: "resolve-prompt", optionId: remoteId });
    s = placed.state;
    // Like the install action, it may first trash cards in that server (CR §8.5.6), Ansel included.
    expect(options(s).map((o) => o.id)).toContain(iceId);
    expect(options(s).map((o) => o.id)).toContain("done");
    expect(s.corp.credits).toBe(credits);
    const result = apply(s, { type: "resolve-prompt", optionId: "done" });
    expect(result.error).toBeUndefined();
    // Outermost, for 1 credit (the ice already there); the run is still at Ansel.
    expect(result.state.corp.servers[remoteId]!.ice).toEqual([iceId, installedId(placed)]);
    expect(result.state.corp.archivesFaceDown).not.toContain(ice.cardId);
    expect(result.state.corp.credits).toBe(credits - 1);
    expect(result.state.run?.approachIndex).toBe(0);
    expect(result.state.run?.phase).toBe("movement");
  });

  it("installs an asset over the one in a remote's root, trashing it", () => {
    const { state, iceId, remoteId, assetId } = encounter();
    const old = putInHand(state, "corp", "30045"); // Urtica Cipher, another asset
    let s = reachInstall(moveCard(old.state, old.cardId, { kind: "server-root", serverId: remoteId }), iceId);
    s = apply(s, { type: "resolve-prompt", optionId: assetId }).state;
    expect(options(s).find((o) => o.id === remoteId)?.label).toBe("Install in Remote 1, trashing its agenda or asset");

    const placed = apply(s, { type: "resolve-prompt", optionId: remoteId });
    s = placed.state;
    expect(s.corp.servers[remoteId]!.root).toEqual([installedId(placed)]);
    expect(s.corp.archivesFaceDown).toContain(old.cardId);
    // Then the optional trash, with Ansel itself still in the server.
    expect(options(s).map((o) => o.id)).toEqual([iceId, "done"]);
    s = apply(s, { type: "resolve-prompt", optionId: "done" }).state;
    expect(s.pendingPrompt).toBeNull();
    expect(s.run?.phase).toBe("movement");
  });

  it("installs nothing when the Corp declines", () => {
    const { state, iceId, assetId } = encounter();
    const result = apply(reachInstall(state, iceId), { type: "resolve-prompt", optionId: "done" });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[assetId]!.zone.kind).toBe("hq");
    expect(result.state.pendingPrompt).toBeNull();
    expect(result.state.run?.phase).toBe("movement");
  });
});
