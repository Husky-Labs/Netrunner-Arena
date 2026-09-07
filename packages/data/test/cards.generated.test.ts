import { describe, expect, it } from "vitest";
import { ALL_CARDS, CARDS_BY_CODE, SOURCE_SHA, getCard } from "../src/cards.generated.js";

describe("cards.generated.ts (spec §4.4)", () => {
  it("has exactly 77 cards", () => {
    expect(ALL_CARDS.length).toBe(77);
  });

  it("has codes 30001-30077 with no gaps or duplicates", () => {
    const codes = ALL_CARDS.map((c) => c.code).sort();
    for (let i = 0; i < 77; i++) {
      expect(codes[i]).toBe(String(30001 + i));
    }
  });

  it("records the pinned source SHA", () => {
    expect(SOURCE_SHA).toMatch(/^[0-9a-f]{40}$/);
  });

  it("matches the expected type_code distribution", () => {
    const counts: Record<string, number> = {};
    for (const c of ALL_CARDS) counts[c.typeCode] = (counts[c.typeCode] ?? 0) + 1;
    expect(counts).toEqual({
      identity: 9,
      event: 8,
      hardware: 6,
      program: 12,
      resource: 5,
      agenda: 8,
      asset: 5,
      ice: 11,
      operation: 9,
      upgrade: 4,
    });
  });

  it("matches the expected side_code distribution", () => {
    const counts: Record<string, number> = {};
    for (const c of ALL_CARDS) counts[c.sideCode] = (counts[c.sideCode] ?? 0) + 1;
    expect(counts).toEqual({ runner: 35, corp: 42 });
  });

  it("has the four Runner identities and five Corp identities named in the spec", () => {
    const identities = ALL_CARDS.filter((c) => c.typeCode === "identity");
    const titles = Object.fromEntries(identities.map((c) => [c.code, c.title]));
    expect(titles["30001"]).toContain("Arcemont");
    expect(titles["30010"]).toContain("Zahya Sadeghi");
    expect(titles["30019"]).toContain("Salonga");
    expect(titles["30076"]).toContain("The Catalyst");
    expect(titles["30035"]).toContain("Haas-Bioroid");
    expect(titles["30043"]).toContain("Jinteki");
    expect(titles["30051"]).toContain("NBN");
    expect(titles["30059"]).toContain("Weyland Consortium");
    expect(titles["30077"]).toContain("The Syndicate");
  });

  it("getCard() looks up by code and throws on unknown codes", () => {
    expect(getCard(ALL_CARDS[0]!.code).title).toBe(ALL_CARDS[0]!.title);
    expect(() => getCard("99999" as never)).toThrow(/Unknown card code/);
  });

  it("CARDS_BY_CODE is frozen and keyed by every card's code", () => {
    expect(Object.isFrozen(CARDS_BY_CODE)).toBe(true);
    expect(Object.keys(CARDS_BY_CODE).length).toBe(77);
  });

  it("preserves card text markup tokens (spec §4)", () => {
    const rene = CARDS_BY_CODE["30001" as never];
    expect(rene?.text).toContain("[credit]");
  });
});
