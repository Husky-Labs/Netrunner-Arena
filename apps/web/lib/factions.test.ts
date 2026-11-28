import { getCard } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { CORP_IDENTITIES, DEFAULT_IDENTITIES, identityRoster, RUNNER_IDENTITIES } from "./deck";
import { FACTION_STYLE } from "./factions";

describe("FACTION_STYLE", () => {
  it("styles every faction an identity in the pool belongs to", () => {
    for (const code of [...CORP_IDENTITIES, ...RUNNER_IDENTITIES]) {
      const style = FACTION_STYLE[getCard(code).factionCode];
      expect(style, `no style for ${getCard(code).title}`).toBeDefined();
      expect(style.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(style.name).not.toBe("");
    }
  });

  it("gives each neutral faction its own side's colour, not a shared grey", () => {
    // The starter identities are neutral and are what the home screen opens
    // on, so the two neutrals deliberately differ from each other.
    expect(FACTION_STYLE["neutral-runner"].color).not.toBe(FACTION_STYLE["neutral-corp"].color);
  });
});

describe("identityRoster", () => {
  it("leads with the side's starter identity", () => {
    expect(identityRoster("corp")[0]).toBe(DEFAULT_IDENTITIES.corp);
    expect(identityRoster("runner")[0]).toBe(DEFAULT_IDENTITIES.runner);
  });

  it("lists every identity for that side exactly once", () => {
    for (const [side, all] of [
      ["corp", CORP_IDENTITIES],
      ["runner", RUNNER_IDENTITIES],
    ] as const) {
      const roster = identityRoster(side);
      expect(roster).toHaveLength(all.length);
      expect(new Set(roster).size).toBe(all.length);
      expect([...roster].sort()).toEqual([...all].sort());
    }
  });

  it("keeps the two sides' rosters apart", () => {
    for (const code of identityRoster("corp")) expect(getCard(code).sideCode).toBe("corp");
    for (const code of identityRoster("runner")) expect(getCard(code).sideCode).toBe("runner");
  });
});
