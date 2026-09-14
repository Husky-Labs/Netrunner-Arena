import { describe, expect, it } from "vitest";
import { ALL_CARDS } from "../src/cards.generated.js";
import {
  DECKS,
  STANDARD_DECKS,
  TUTORIAL_DECKS,
  deckCodes,
  deckForIdentity,
  deckSize,
  getDeck,
  minimumAgendaPoints,
  validateDeck,
  type DeckDef,
} from "../src/decks.js";

/** A copy of `id` with some card counts changed; 0 removes the card. */
function edited(id: string, changes: Record<string, number>): DeckDef {
  const cards: Record<string, number> = { ...getDeck(id).cards };
  for (const [code, count] of Object.entries(changes)) {
    if (count === 0) delete cards[code];
    else cards[code] = count;
  }
  return { ...getDeck(id), cards: cards as DeckDef["cards"] };
}

function ruleNumbers(errors: string[]): string[] {
  return errors.map((e) => e.slice(0, e.indexOf(":")));
}

describe("decks (spec §8)", () => {
  it("has one deck per identity in the card pool, on that identity's side", () => {
    const identities = ALL_CARDS.filter((c) => c.typeCode === "identity");
    expect(DECKS).toHaveLength(identities.length);
    for (const identity of identities) {
      expect(deckForIdentity(identity.code).side).toBe(identity.sideCode);
    }
    expect(new Set(DECKS.map((d) => d.id)).size).toBe(DECKS.length);
  });

  it("reproduces the official list sizes", () => {
    const sizes = Object.fromEntries(DECKS.map((d) => [d.id, deckSize(d)]));
    expect(sizes).toEqual({
      "tutorial-catalyst": 30,
      "tutorial-syndicate": 34,
      "party-hard": 40,
      "stolen-goods": 40,
      "planning-ahead": 40,
      "discretion-advised": 44,
      "advanced-yomi": 44,
      "hyper-velocity": 44,
      "quick-and-dirty": 44,
    });
  });

  it("expands to one code per copy", () => {
    for (const d of DECKS) expect(deckCodes(d)).toHaveLength(deckSize(d));
  });

  it.each(STANDARD_DECKS.map((d) => [d.id, d] as const))("%s is legal under CR §1.4", (_id, d) => {
    expect(validateDeck(d)).toEqual([]);
  });

  // CR §1.4.1a: the starter identities are for their starter decks only, so
  // full deckbuilding doesn't apply to the tutorial decks. Every other rule
  // still holds for them (The Syndicate's 34 cards carry 14 agenda points).
  it.each(TUTORIAL_DECKS.map((d) => [d.id, d] as const))("%s breaks only CR §1.4.1a", (_id, d) => {
    expect(ruleNumbers(validateDeck(d))).toEqual(["1.4.1a"]);
  });
});

describe("validateDeck (spec §5.5, CR §1.4)", () => {
  it("1.4.3: below the identity's minimum deck size", () => {
    expect(ruleNumbers(validateDeck(edited("stolen-goods", { "30030": 0 })))).toEqual(["1.4.3"]);
  });

  it("1.4.4: a card from the other side", () => {
    expect(ruleNumbers(validateDeck(edited("party-hard", { "30075": 1 })))).toEqual(["1.4.4"]);
  });

  it("1.4.4: an out-of-faction agenda", () => {
    // Jinteki swaps Longevity Serum for Weyland's Above the Law.
    expect(ruleNumbers(validateDeck(edited("advanced-yomi", { "30044": 0, "30060": 1 })))).toEqual(["1.4.4"]);
  });

  it("1.4.5: influence over the identity's limit, counted per copy", () => {
    // Planning Ahead spends all 15; one Wildcat Strike (anarch, 1) goes over.
    expect(ruleNumbers(validateDeck(edited("planning-ahead", { "30002": 1 })))).toEqual(["1.4.5"]);
  });

  it("1.4.6: too few agenda points for the deck size", () => {
    expect(ruleNumbers(validateDeck(edited("quick-and-dirty", { "30060": 0 })))).toEqual(["1.4.6"]);
  });

  it("1.4.6: the required range by deck size", () => {
    expect([40, 44, 45, 49, 50, 54, 55, 60].map(minimumAgendaPoints)).toEqual([18, 18, 20, 20, 22, 22, 24, 26]);
  });

  it("1.4.7: over a card's deck limit", () => {
    // Luminal Transubstantiation is limit 1 per deck; a second copy keeps 45 cards at 20 points.
    expect(ruleNumbers(validateDeck(edited("discretion-advised", { "30036": 2 })))).toEqual(["1.4.7"]);
  });

  it("1.4.7: more than 3 copies by name", () => {
    expect(ruleNumbers(validateDeck(edited("party-hard", { "30030": 4 })))).toEqual(["1.4.7"]);
  });

  it("allows several copies of a unique card", () => {
    // Uniqueness limits installed copies, not deck copies: Party Hard runs 3 Carnivore and 3 Cookbook.
    expect(getDeck("party-hard").cards["30003" as keyof DeckDef["cards"]]).toBe(3);
    expect(validateDeck(getDeck("party-hard"))).toEqual([]);
  });
});
