import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import type { GameState } from "../../src/state/game.js";
import type { InstanceId, ServerId } from "../../src/state/ids.js";
import { finishInstall, installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { accessInRootOrder, fastForwardToRunnerTurn } from "../helpers/runScenario.js";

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
    s = finishInstall(placed.state);
  }

  s = fastForwardToRunnerTurn(s);
  s = { ...s, runner: { ...s.runner, credits: 20 } };
  const carnivore = putInHand(s, "runner", "30003");
  s = apply(carnivore.state, { type: "click-install", cardId: carnivore.cardId }).state;
  // Pad the grip to 6 cards so there's always at least 2+2 to pay Carnivore's cost with twice.
  while (s.runner.grip.length < 6) {
    s = apply(s, { type: "click-draw" }).state;
  }
  return { state: s, carnivoreId: carnivore.cardId, remoteId, assetId: installedId(installed) };
}

/** Runs the (iceless) remote and breaches it; the Corp declines to rez anything as the Runner approaches, and a root holding two cards is taken in its own order. */
function breach(state: GameState, remoteId: ServerId): GameState {
  let s = apply(state, { type: "run", serverId: remoteId }).state;
  s = apply(s, { type: "continue-movement" }).state;
  if (s.run?.phase === "approach-server") s = apply(s, { type: "no-rez" }).state;
  return accessInRootOrder(s);
}

/** Pays Carnivore's cost with the first two grip cards offered, returning them. */
function payWithFirstTwoGripCards(state: GameState): { state: GameState; paid: InstanceId[] } {
  let s = state;
  const paid: InstanceId[] = [];
  for (let i = 0; i < 2; i++) {
    expect(s.pendingPrompt?.kind).toBe("grip-trash-cost");
    const pick = (s.pendingPrompt!.options as InstanceId[])[0]!;
    paid.push(pick);
    s = apply(s, { type: "resolve-prompt", optionId: pick }).state;
  }
  return { state: s, paid };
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
    expect(s.pendingPrompt?.options).toContain("trash-with-ability");
  });

  it("trashes the accessed card and the 2 grip cards the Runner chooses, without paying the printed trash cost", () => {
    const { state, remoteId, assetId, carnivoreId } = setupWithCarnivoreAndTarget();
    const afterRun = breach(state, remoteId);
    const gripBefore = afterRun.runner.grip.length;
    const creditsBefore = afterRun.runner.credits;
    const chose = apply(afterRun, { type: "resolve-prompt", optionId: "trash-with-ability" });
    expect(chose.error).toBeUndefined();
    expect(chose.state.pendingPrompt?.options).toEqual(afterRun.runner.grip);

    const { state: result, paid } = payWithFirstTwoGripCards(chose.state);
    expect(result.corp.archivesFaceUp).toContain(assetId);
    expect(result.runner.grip.length).toBe(gripBefore - 2);
    expect(result.runner.heap).toEqual(expect.arrayContaining(paid));
    expect(result.runner.credits).toBe(creditsBefore); // no credits spent
    expect(result.cards[carnivoreId]!.flags.usedTrashWhileAccessingThisTurn).toBe(true);
  });

  it("is once per turn — not offered again for a second access in the same breach", () => {
    const { state, remoteId } = setupWithCarnivoreAndTarget({ withUpgrade: true });
    let s = breach(state, remoteId);
    expect(s.pendingPrompt?.options).toContain("trash-with-ability");
    s = apply(s, { type: "resolve-prompt", optionId: "trash-with-ability" }).state;
    s = payWithFirstTwoGripCards(s).state;
    // The breach continues automatically into the second root card.
    expect(s.pendingPrompt?.kind).toBe("access-trash-decision");
    const options = (s.pendingPrompt?.options ?? []) as string[];
    expect(options).not.toContain("trash-with-ability");
  });
});
