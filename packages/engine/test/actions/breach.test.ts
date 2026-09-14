import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import type { ApplyResult } from "../../src/actions/types.js";
import { newGame, type GameState } from "../../src/state/game.js";
import type { InstanceId } from "../../src/state/ids.js";
import { moveCard } from "../../src/state/zones.js";
import { finishInstall, putInHand, putOnTopOfRD, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("breach and access (CR §11.5/§11.6)", () => {
  it("steals an agenda accessed from the top of R&D automatically — no prompt", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state: withAgenda } = putOnTopOfRD(base, "30044"); // Longevity Serum, 2 points
    let state = apply(withAgenda, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state; // no ice -> Movement -> approach server
    expect(state.pendingPrompt).toBeNull();
    expect(state.run).toBeNull();
    expect(state.runner.agendaPoints).toBe(2);
  });

  it("offers a pay-to-trash decision for a card with a trash cost, and trashing costs credits", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state: withAsset } = putOnTopOfRD(base, "30037"); // Nico Campaign, trash cost 2
    let state = { ...withAsset, runner: { ...withAsset.runner, credits: 10 } };
    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    expect(state.pendingPrompt?.kind).toBe("access-trash-decision");

    const before = state.runner.credits;
    const trashed = apply(state, { type: "resolve-prompt", optionId: "trash" });
    expect(trashed.error).toBeUndefined();
    expect(trashed.state.runner.credits).toBe(before - 2);
    expect(trashed.state.run).toBeNull();
    expect(trashed.state.corp.archivesFaceUp.length).toBeGreaterThan(0);
  });

  it("does not offer to trash a card the Runner can't afford — access completes silently instead, same as a card with no trash cost", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state: withAsset, cardId } = putOnTopOfRD(base, "30037"); // Nico Campaign, trash cost 2
    let state = { ...withAsset, runner: { ...withAsset.runner, credits: 1 } }; // one short of the cost
    state = apply(state, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;

    expect(state.pendingPrompt).toBeNull();
    expect(state.run).toBeNull();
    expect(state.runner.credits).toBe(1);
    expect(state.corp.archivesFaceUp).not.toContain(cardId);

    // Even if something tried to force a trash through anyway (there's no
    // pending prompt to attach it to here, but the same guard applies when
    // one exists — see the "offers a pay-to-trash decision" test above for
    // the in-prompt rejection), apply() must never let credits go negative.
    const forced = apply(state, { type: "resolve-prompt", optionId: "trash" });
    expect(forced.error).toBeDefined();
    expect(forced.state.runner.credits).toBe(1);
  });

  it("skipping the trash decision leaves the card in place and costs nothing", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state: withAsset, cardId } = putOnTopOfRD(base, "30037");
    let state = apply(withAsset, { type: "run", serverId: "rd" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    const before = state.runner.credits;
    const skipped = apply(state, { type: "resolve-prompt", optionId: "skip" });
    expect(skipped.error).toBeUndefined();
    expect(skipped.state.runner.credits).toBe(before);
    expect(skipped.state.corp.rd).toContain(cardId);
    expect(skipped.state.run).toBeNull();
  });

  it("reveals every facedown Archives card when breached", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state: withAgenda, cardId } = putOnTopOfRD(base, "30075"); // Hedge Fund, operation, no trash cost when accessed? (has none in SG)
    // Move it into Archives facedown directly for this test (simulating a discard).
    const facedown = {
      ...withAgenda,
      cards: { ...withAgenda.cards, [cardId]: { ...withAgenda.cards[cardId]!, zone: { kind: "archives", faceup: false }, facedown: true } },
      corp: { ...withAgenda.corp, rd: withAgenda.corp.rd.filter((id) => id !== cardId), archivesFaceDown: [cardId] },
    } as typeof withAgenda;

    let state = apply(facedown, { type: "run", serverId: "archives" }).state;
    state = apply(state, { type: "continue-movement" }).state;
    // Archives access has no steal/trash decision here (Hedge Fund has no trash cost printed).
    expect(state.corp.archivesFaceDown.length).toBe(0);
    expect(state.corp.archivesFaceUp).toContain(cardId);
    expect(state.cards[cardId]!.facedown).toBe(false);
  });
});

describe("access order with a card in a central's root (CR §7.3.4)", () => {
  /** The Runner's turn with Malapert Data Vault (trash 4) unrezzed in `serverId`'s root, 10 credits to trash with, and a broke Corp so no rez window pauses the run. */
  function withRootUpgrade(serverId: "hq" | "rd"): { state: GameState; upgradeId: InstanceId } {
    const placed = putInHand(newGame(testSetup()), "corp", "30066");
    const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { serverId } });
    if (installed.error) throw new Error(installed.error.message);
    const state = fastForwardToRunnerTurn(finishInstall(installed.state));
    // Installed facedown from HQ, the upgrade has a new id (#37): take it from the root.
    const root = state.corp.servers[serverId]!.root;
    return {
      state: { ...state, runner: { ...state.runner, credits: 10 }, corp: { ...state.corp, credits: 0 } },
      upgradeId: root[root.length - 1]!,
    };
  }

  /** Empties HQ into R&D, leaving only a Nico Campaign (trash 2) there. */
  function onlyNicoInHQ(state: GameState): { state: GameState; cardId: InstanceId } {
    let next = state;
    for (const id of [...state.corp.hq]) next = moveCard(next, id, { kind: "rd" });
    return putInHand(next, "corp", "30037");
  }

  function breach(state: GameState, serverId: "hq" | "rd"): ApplyResult {
    const ran = apply(state, { type: "run", serverId });
    return apply(ran.state, { type: "continue-movement" });
  }

  function accessedIds(result: ApplyResult): InstanceId[] {
    return result.events.filter((e) => e.kind === "accessed").map((e) => e.cardId as InstanceId);
  }

  /** Answers the access-order prompt with `first`, declines every trash, and returns the cards accessed, in order. Only the first prompt asks for an order. */
  function accessInOrder(breached: ApplyResult, first: string): InstanceId[] {
    let result = apply(breached.state, { type: "resolve-prompt", optionId: first });
    const accessed = accessedIds(result);
    while (result.state.pendingPrompt) {
      expect(result.state.pendingPrompt.kind).toBe("access-trash-decision");
      result = apply(result.state, { type: "resolve-prompt", optionId: "skip" });
      expect(result.error).toBeUndefined();
      accessed.push(...accessedIds(result));
    }
    expect(result.state.run).toBeNull();
    return accessed;
  }

  it("R&D: offers the root card or the top card of R&D, and accesses them in the order chosen", () => {
    const { state, upgradeId } = withRootUpgrade("rd");
    const { state: stacked, cardId: topId } = putOnTopOfRD(state, "30037");

    const breached = breach(stacked, "rd");
    expect(accessedIds(breached)).toEqual([]);
    expect(breached.state.pendingPrompt?.kind).toBe("access-order");
    expect((breached.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual([upgradeId, "deck"]);

    expect(accessInOrder(breached, "deck")).toEqual([topId, upgradeId]);
    expect(accessInOrder(breached, upgradeId)).toEqual([upgradeId, topId]);
  });

  it("HQ: offers the root card or a random card from HQ, and accesses them in the order chosen", () => {
    const { state, upgradeId } = withRootUpgrade("hq");
    const { state: oneCard, cardId: nicoId } = onlyNicoInHQ(state);

    const breached = breach(oneCard, "hq");
    expect(breached.state.pendingPrompt?.kind).toBe("access-order");
    expect((breached.state.pendingPrompt!.options as { id: string; label: string }[]).map((o) => o.label)).toEqual([
      "Access a card in the root",
      "Access a random card from HQ",
    ]);

    expect(accessInOrder(breached, "deck")).toEqual([nicoId, upgradeId]);
    expect(accessInOrder(breached, upgradeId)).toEqual([upgradeId, nicoId]);
  });

  it("doesn't ask when HQ is empty: the root card is the only candidate", () => {
    const { state, upgradeId } = withRootUpgrade("hq");
    const emptied = onlyNicoInHQ(state);
    const empty = moveCard(emptied.state, emptied.cardId, { kind: "rd" });
    expect(empty.corp.hq).toEqual([]);

    const breached = breach(empty, "hq");
    expect(breached.state.pendingPrompt?.kind).toBe("access-trash-decision");
    expect(breached.state.pendingPrompt?.source).toBe(upgradeId);
  });

  it("rejects an option the prompt didn't offer", () => {
    const { state } = withRootUpgrade("rd");
    const breached = breach(state, "rd");
    expect(apply(breached.state, { type: "resolve-prompt", optionId: "skip" }).error).toBeDefined();
  });
});
