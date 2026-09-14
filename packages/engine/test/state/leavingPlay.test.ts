import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { moveCard } from "../../src/state/zones.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

describe("cards leaving play", () => {
  it("lose their counters and memory, but a self-trashing ability still counts the counters (Fermenter)", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30007");
    let s = apply(state, { type: "click-install", cardId }).state;
    s = { ...s, cards: { ...s.cards, [cardId]: { ...s.cards[cardId]!, counters: { ...s.cards[cardId]!.counters, virus: 3 } } } };
    const creditsBefore = s.runner.credits;

    const result = apply(s, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(creditsBefore + 6);
    expect(result.state.runner.heap).toContain(cardId);
    expect(result.state.cards[cardId]!.counters.virus).toBe(0);
    expect(result.state.runner.memoryUnits.used).toBe(0);
  });

  it("come off the board unrezzed and without advancement counters", () => {
    const base = newGame(testSetup());
    const rich = { ...base, corp: { ...base.corp, credits: 20 } };
    const placed = putInHand(rich, "corp", "30061"); // Clearinghouse, advanceable
    const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
    const cardId = installedId(installed);
    let s = apply(installed.state, { type: "rez", cardId }).state;
    s = apply(s, { type: "click-advance", cardId }).state;
    expect(s.cards[cardId]!.counters.advancement).toBe(1);

    const trashed = moveCard(s, cardId, { kind: "archives", faceup: true });
    expect(trashed.cards[cardId]!.rezzed).toBe(false);
    expect(trashed.cards[cardId]!.counters.advancement).toBe(0);
  });
});
