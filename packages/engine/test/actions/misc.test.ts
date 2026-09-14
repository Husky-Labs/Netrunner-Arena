import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";

describe("advance, trash-resource, remove-tag, purge (CR §5.2.6f-h, §5.2.7f)", () => {
  it("advance costs 1 click + 1 credit and adds an advancement counter", () => {
    const base = newGame(testSetup());
    const placed = putInHand(base, "corp", "30044"); // agenda
    const install = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
    const cardId = installedId(install);
    const before = install.state.corp.credits;
    const result = apply(install.state, { type: "click-advance", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.counters.advancement).toBe(1);
    expect(result.state.corp.credits).toBe(before - 1);
  });

  it("can advance a non-agenda card whose text says it can be advanced", () => {
    const fresh = newGame(testSetup());
    const base = { ...fresh, corp: { ...fresh.corp, credits: 10 } };
    const placed = putInHand(base, "corp", "30063"); // Pharos, ice with "you can advance this"
    const install = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
    const cardId = installedId(install);
    const result = apply(install.state, { type: "click-advance", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.counters.advancement).toBe(1);
  });

  it("rejects advancing a non-agenda card with no advancement text (CR §5.2.6f)", () => {
    const fresh = newGame(testSetup());
    const base = { ...fresh, corp: { ...fresh.corp, credits: 10 } };
    const placed = putInHand(base, "corp", "30038"); // Ansel 1.0, plain bioroid ice
    const install = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
    const cardId = installedId(install);
    const result = apply(install.state, { type: "click-advance", cardId });
    expect(result.error).toBeDefined();
    expect(result.state.cards[cardId]!.counters.advancement).toBe(0);
  });

  it("trash-resource requires the Runner to be tagged", () => {
    const fresh = newGame(testSetup());
    const base = { ...fresh, corp: { ...fresh.corp, credits: 10 } };
    const { state: withResource, cardId } = putInHand(base, "runner", "30009"); // Cookbook, resource
    let s = { ...withResource, runner: { ...withResource.runner, credits: 10 } };
    // Fast-forward to the Runner's action phase to install it.
    for (let i = 0; i < 3; i++) s = apply(s, { type: "click-credit" }).state;
    if (s.pendingPrompt) s = apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state;
    s = apply(s, { type: "click-install", cardId }).state;
    // Now back on the Corp's next turn, not tagged: illegal.
    for (let i = 0; i < 4; i++) s = apply(s, { type: "click-credit" }).state;
    expect(s.turn.activePlayer).toBe("corp");
    const untagged = apply(s, { type: "click-trash-resource", targetId: cardId });
    expect(untagged.error).toBeDefined();

    const tagged = { ...s, runner: { ...s.runner, tags: 1 } };
    const result = apply(tagged, { type: "click-trash-resource", targetId: cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.heap).toContain(cardId);
  });

  it("remove-tag costs 1 click + 2 credits and decrements tags", () => {
    const fresh = newGame(testSetup());
    let s: typeof fresh = fresh;
    for (let i = 0; i < 3; i++) s = apply(s, { type: "click-credit" }).state;
    if (s.pendingPrompt) s = apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state;
    s = { ...s, runner: { ...s.runner, tags: 1 } };
    const result = apply(s, { type: "click-remove-tag" });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.tags).toBe(0);
    expect(result.state.runner.credits).toBe(s.runner.credits - 2);
  });

  it("purge costs 3 clicks and zeroes every virus counter", () => {
    const base = newGame(testSetup());
    const { state: withResource, cardId } = putInHand(base, "runner", "30009");
    const withVirus = {
      ...withResource,
      cards: {
        ...withResource.cards,
        [cardId]: { ...withResource.cards[cardId]!, counters: { ...withResource.cards[cardId]!.counters, virus: 3 } },
      },
    };
    const result = apply(withVirus, { type: "click-purge" });
    expect(result.error).toBeUndefined();
    expect(result.state.cards[cardId]!.counters.virus).toBe(0);
    expect(result.state.corp.clicks).toBe(withVirus.corp.clicks - 3);
  });
});
