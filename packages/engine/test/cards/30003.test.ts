import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import type { GameState } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

/** Nico Campaign (an asset with a trash cost) in a new remote — plus, if asked, Anoetic Void (an upgrade, trash cost 1) beside it. */
function setupWithCarnivoreAndTarget({ withUpgrade = false } = {}) {
  let s = newGame(testSetup());
  s = { ...s, corp: { ...s.corp, credits: 20 } };
  const asset = putInHand(s, "corp", "30037");
  const installed = apply(asset.state, { type: "click-install", cardId: asset.cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  s = installed.state;
  const remoteId = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))! as ServerId;
  if (withUpgrade) {
    const upgrade = putInHand(s, "corp", "30050");
    const placed = apply(upgrade.state, { type: "click-install", cardId: upgrade.cardId, destination: { serverId: remoteId } });
    if (placed.error) throw new Error(placed.error.message);
    s = placed.state;
  }

  s = fastForwardToRunnerTurn(s);
  s = { ...s, runner: { ...s.runner, credits: 20 } };
  const carnivore = putInHand(s, "runner", "30003");
  s = apply(carnivore.state, { type: "click-install", cardId: carnivore.cardId }).state;
  // Pad the grip to 6 cards so there's always at least 2+2 to pay Carnivore's cost with twice.
  while (s.runner.grip.length < 6) {
    s = apply(s, { type: "click-draw" }).state;
  }
  return { state: s, carnivoreId: carnivore.cardId, remoteId, assetId: asset.cardId };
}

/** Runs the (iceless) remote and breaches it; the Corp declines to rez anything as the Runner approaches. */
function breach(state: GameState, remoteId: ServerId): GameState {
  let s = apply(state, { type: "run", serverId: remoteId }).state;
  s = apply(s, { type: "continue-movement" }).state;
  if (s.run?.phase === "approach-server") s = apply(s, { type: "no-rez" }).state;
  return s;
}

describe("30003 Carnivore", () => {
  it("grants +1 memory unit on install", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30003");
    const muBefore = state.runner.memoryUnits.available;
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.memoryUnits.available).toBe(muBefore + 1);
  });

  it("cannot be installed without its 4-credit cost", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const poor = { ...base, runner: { ...base.runner, credits: 3 } };
    const { state, cardId } = putInHand(poor, "runner", "30003");
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeDefined();
  });

  it("offers trashing the accessed card via Carnivore's cost during a breach", () => {
    const { state, remoteId, assetId } = setupWithCarnivoreAndTarget();
    const s = breach(state, remoteId);
    expect(s.pendingPrompt?.kind).toBe("access-trash-decision");
    expect(s.pendingPrompt?.source).toBe(assetId);
    expect(s.pendingPrompt?.options).toContain("trash-via-carnivore");
  });

  it("trashes the accessed card and 2 grip cards, without paying the printed trash cost", () => {
    const { state, remoteId, assetId, carnivoreId } = setupWithCarnivoreAndTarget();
    const afterRun = breach(state, remoteId);
    const gripBefore = afterRun.runner.grip.length;
    const creditsBefore = afterRun.runner.credits;
    const result = apply(afterRun, { type: "resolve-prompt", optionId: "trash-via-carnivore" });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.archivesFaceUp).toContain(assetId);
    expect(result.state.runner.grip.length).toBe(gripBefore - 2);
    expect(result.state.runner.credits).toBe(creditsBefore); // no credits spent
    expect(result.state.cards[carnivoreId]!.flags.usedCarnivoreThisTurn).toBe(true);
  });

  it("is once per turn — not offered again for a second access in the same breach", () => {
    const { state, remoteId } = setupWithCarnivoreAndTarget({ withUpgrade: true });
    let s = breach(state, remoteId);
    expect(s.pendingPrompt?.options).toContain("trash-via-carnivore");
    s = apply(s, { type: "resolve-prompt", optionId: "trash-via-carnivore" }).state;
    // The breach continues automatically into the second root card.
    expect(s.pendingPrompt?.kind).toBe("access-trash-decision");
    const options = (s.pendingPrompt?.options ?? []) as string[];
    expect(options).not.toContain("trash-via-carnivore");
  });
});
