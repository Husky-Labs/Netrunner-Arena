import { DECKS, deckCodes, getCard, type CardDef } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { SUBTYPE_ENTRIES, cardKey } from "./cardKey";
import { GLOSSARY } from "./glossary";

const deckCards: CardDef[] = [...new Set(DECKS.flatMap((deck) => [deck.identity, ...deckCodes(deck)]))].map((code) => getCard(code));

function firstCard(predicate: (def: CardDef) => boolean): CardDef {
  const def = deckCards.find(predicate);
  if (!def) throw new Error("no deck card matches");
  return def;
}

const labels = (def: CardDef, strength: number | null = null) => cardKey(def, strength).rows.map((row) => row.label);

describe("card key over every card in the decks", () => {
  it("explains every subtype, with no missing glossary entry", () => {
    const others = GLOSSARY.find((entry) => entry.id === "other-subtypes")!.aliases;
    for (const def of deckCards) {
      const chips = cardKey(def).chips;
      expect(chips[0]?.entryId, def.title).toBe(def.typeCode);
      for (const subtype of def.subtypes) {
        const chip = chips.find((c) => c.name === subtype || c.entryId === SUBTYPE_ENTRIES[subtype]);
        expect(chip, `${def.title}: ${subtype}`).toBeDefined();
        // A subtype with no entry of its own must be listed under "Other subtypes", so the glossary search finds it.
        if (!SUBTYPE_ENTRIES[subtype]) expect(others, subtype).toContain(subtype);
      }
    }
  });

  it("gives every row a value and an explanation", () => {
    for (const def of deckCards) {
      for (const row of cardKey(def).rows) {
        expect(row.value, `${def.title}: ${row.label}`).not.toBe("");
        expect(row.text, `${def.title}: ${row.label}`).not.toBe("");
      }
    }
  });
});

describe("card key rows", () => {
  it("names the cost for the card type", () => {
    expect(labels(firstCard((d) => d.typeCode === "ice"))).toContain("Rez cost");
    expect(labels(firstCard((d) => d.typeCode === "asset" && d.trashCost !== null))).toEqual(expect.arrayContaining(["Rez cost", "Trash cost"]));
    expect(labels(firstCard((d) => d.typeCode === "program"))).toContain("Install cost");
    expect(labels(firstCard((d) => d.typeCode === "operation"))).toContain("Play cost");
    expect(labels(firstCard((d) => d.typeCode === "event"))).toContain("Play cost");
  });

  it("counts ice subroutines and gives its strength", () => {
    const ice = firstCard((d) => d.typeCode === "ice" && d.text.includes("[subroutine]"));
    const count = ice.text.match(/\[subroutine\]/g)!.length;
    const row = cardKey(ice).rows.find((r) => r.label.startsWith("Subroutine"));
    expect(row?.value).toBe(`${count}`);
    expect(labels(ice)).toContain("Strength");
  });

  it("shows an icebreaker's current strength when it isn't the printed one", () => {
    const breaker = firstCard((d) => d.typeCode === "program" && d.subtypes.includes("Icebreaker") && d.strength !== null);
    const printed = breaker.typeCode === "program" ? breaker.strength! : 0;
    expect(cardKey(breaker).rows.find((r) => r.label === "Strength")?.value).toBe(`${printed}`);
    const boosted = cardKey(breaker, printed + 2).rows.find((r) => r.label === "Strength")!;
    expect(boosted.value).toBe(`${printed + 2}`);
    expect(boosted.text).toMatch(new RegExp(`^It's ${printed + 2} right now; the card says ${printed}\\.`));
    expect(labels(breaker)).toContain("Memory cost");
  });

  it("gives an agenda's requirement and points, and marks influence as deckbuilding only", () => {
    const agenda = firstCard((d) => d.typeCode === "agenda");
    expect(labels(agenda)).toEqual(["Advancement requirement", "Agenda points"]);
    const influential = firstCard((d) => "influenceCost" in d && (d.influenceCost ?? 0) > 0);
    expect(cardKey(influential).rows.find((r) => r.label === "Influence")?.text).toContain("does nothing in play");
  });

  it("gives a Runner identity its link and deck size", () => {
    expect(labels(firstCard((d) => d.typeCode === "identity" && d.sideCode === "runner"))).toEqual(expect.arrayContaining(["Link", "Minimum deck size"]));
  });
});

describe("card key chips", () => {
  const operation = firstCard((d) => d.typeCode === "operation");

  it("finds keywords in the text, in glossary order, once each", () => {
    const chips = cardKey({ ...operation, subtypes: [], uniqueness: false, text: "Do 2 net damage. Do 1 more net damage. The Runner loses [click]." }).chips;
    expect(chips.map((c) => c.entryId)).toEqual(["operation", "clicks", "net-damage"]);
  });

  it("explains a subtype with no rules of its own by name", () => {
    const chip = cardKey({ ...operation, subtypes: ["Gray Ops"], text: "" }).chips.find((c) => c.name === "Gray Ops");
    expect(chip).toMatchObject({ entryId: "other-subtypes", text: "A subtype with no rules of its own. It matters only when a card mentions it." });
  });

  it("says which breakers handle each type of ice, and marks unique cards", () => {
    const chips = cardKey({ ...operation, subtypes: ["Sentry"], uniqueness: true, text: "" }).chips;
    expect(chips.find((c) => c.entryId === "sentry")?.text).toContain("Killers");
    expect(chips.map((c) => c.entryId)).toContain("unique");
  });

  it("doesn't take Run from phrases with entries of their own, or Host from hostile", () => {
    const ids = (text: string) => cardKey({ ...operation, subtypes: [], uniqueness: false, text }).chips.map((c) => c.entryId);
    expect(ids("After a successful run, end the run.")).toEqual(["operation", "end-the-run", "successful-run"]);
    expect(ids("Make a run on HQ.")).toEqual(["operation", "run", "hq"]);
    expect(ids("A hostile takeover.")).toEqual(["operation"]);
  });

  it("leaves out chips a row or an icebreaker's own chip already explains", () => {
    const breaker = firstCard((d) => d.typeCode === "program" && d.subtypes.includes("Icebreaker") && d.strength !== null);
    const ids = cardKey({ ...breaker, text: "Interface → 1c: Break 1 subroutine. 1c: +1 strength. Uses [mu]." }).chips.map((c) => c.entryId);
    expect(ids).not.toContain("strength");
    expect(ids).not.toContain("subroutine");
    expect(ids).not.toContain("break");
    expect(ids).not.toContain("memory-units");
    expect(ids).toContain("icebreaker");
  });

  it("leaves out the subroutine chip on ice, which has a row for them, and ignores HTML in text", () => {
    const ice = firstCard((d) => d.typeCode === "ice");
    const ids = cardKey({ ...ice, subtypes: [], text: "<strong>[subroutine]</strong> End the run." }).chips.map((c) => c.entryId);
    expect(ids).toEqual(["ice", "end-the-run"]);
  });
});
