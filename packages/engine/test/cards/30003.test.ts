import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function setupWithCarnivoreAndTarget(targetCount = 1) {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  let s = state;
  let remoteId: string | null = null;
  const assetIds: string[] = [];
  for (let i = 0; i < targetCount; i++) {
    const asset = putInHand(s, "corp", "30037"); // Nico Campaign — has a printed trash cost
    const destination = remoteId ? { serverId: remoteId as never } : { newRemote: true as const };
    const installed = apply(asset.state, { type: "click-install", cardId: asset.cardId, destination });
    if (installed.error) throw new Error(installed.error.message);
    s = installed.state;
    remoteId = remoteId ?? Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))!;
    assetIds.push(asset.cardId);
  }

  s = fastForwardToRunnerTurn(s);
  s = { ...s, runner: { ...s.runner, credits: 20 } };
  const carnivore = putInHand(s, "runner", "30003");
  s = apply(carnivore.state, { type: "click-install", cardId: carnivore.cardId }).state;
  // Pad the grip to 6 cards so there's always at least 2+2 to pay Carnivore's cost with twice.
  while (s.runner.grip.length < 6) {
    s = apply(s, { type: "click-draw" }).state;
  }
  return { state: s, carnivoreId: carnivore.cardId, remoteId: remoteId as never, assetId: assetIds[0]!, assetIds };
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
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "continue-movement" }).state; // no ice — an explicit decision is still needed to enter the server
    expect(s.pendingPrompt?.kind).toBe("access-trash-decision");
    expect(s.pendingPrompt?.source).toBe(assetId);
    expect(s.pendingPrompt?.options).toContain("trash-via-carnivore");
  });

  it("trashes the accessed card and 2 grip cards, without paying the printed trash cost", () => {
    const { state, remoteId, assetId, carnivoreId } = setupWithCarnivoreAndTarget();
    let afterRun = apply(state, { type: "run", serverId: remoteId }).state;
    afterRun = apply(afterRun, { type: "continue-movement" }).state;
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
    const { state, remoteId } = setupWithCarnivoreAndTarget(2);
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.pendingPrompt?.options).toContain("trash-via-carnivore");
    // Resolve the first access by skipping (keeping the grip cost unspent),
    // so the second target below is reached with its own real choice.
    s = apply(s, { type: "resolve-prompt", optionId: "trash-via-carnivore" }).state;
    // The breach continues automatically into the second root card.
    expect(s.pendingPrompt?.kind).toBe("access-trash-decision");
    const options = (s.pendingPrompt?.options ?? []) as string[];
    expect(options).not.toContain("trash-via-carnivore");
  });
});
