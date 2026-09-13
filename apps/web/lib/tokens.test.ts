import { describe, expect, it } from "vitest";
import { cardTokens } from "./tokens";

const none = { advancement: 0, credit: 0, virus: 0, power: 0, agenda: 0 };

describe("cardTokens", () => {
  it("is empty for a card with no counters", () => {
    expect(cardTokens(none)).toEqual([]);
  });

  it("lists only the kinds present, advancement first, with spoken labels", () => {
    expect(cardTokens({ ...none, credit: 6, advancement: 1, virus: 2 })).toEqual([
      { kind: "advancement", count: 1, label: "1 advancement token" },
      { kind: "virus", count: 2, label: "2 virus counters" },
      { kind: "credit", count: 6, label: "6 credits" },
    ]);
  });
});
