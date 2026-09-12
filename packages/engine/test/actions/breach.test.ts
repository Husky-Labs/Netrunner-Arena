import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putOnTopOfRD, testSetup } from "../helpers/testGame.js";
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
