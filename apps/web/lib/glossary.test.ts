import type { InstanceId, PlayerView, Side } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import {
  GLOSSARY,
  GLOSSARY_GROUPS,
  agendaTip,
  badPublicityTip,
  clicksTip,
  creditsTip,
  linkTip,
  memoryTip,
  runCreditsTip,
  scoredAgendaTip,
  searchGlossary,
  tagsTip,
} from "./glossary";

describe("glossary entries", () => {
  it("have unique ids and fill every group", () => {
    const ids = GLOSSARY.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const group of GLOSSARY_GROUPS) expect(GLOSSARY.some((entry) => entry.group === group)).toBe(true);
  });

  it("only use card-text symbols that CardText draws", () => {
    const drawn = new Set(["click", "credit", "trash", "recurring-credit", "subroutine", "link", "mu", "interrupt"]);
    for (const entry of GLOSSARY) {
      const written = `${"symbol" in entry ? entry.symbol : ""} ${entry.text}`;
      const unknown = [...written.matchAll(/\[([a-z-]+)\]/g)].map((match) => match[1]).filter((symbol) => !drawn.has(symbol!));
      expect(unknown, entry.id).toEqual([]);
    }
  });
});

describe("glossary search", () => {
  it("matches everything when empty", () => {
    expect(searchGlossary("  ")).toHaveLength(GLOSSARY.length);
  });

  it("puts name matches before entries that only mention the word", () => {
    const ids = searchGlossary("tag").map((entry) => entry.id);
    expect(ids[0]).toBe("tags");
    expect(ids).toContain("resource");
  });

  it("finds entries by their other names, ignoring case", () => {
    expect(searchGlossary("brain damage")[0]?.id).toBe("core-damage");
    expect(searchGlossary("pump")[0]?.id).toBe("boost");
    expect(searchGlossary("MU")[0]?.id).toBe("memory-units");
    expect(searchGlossary("megacorp")[0]?.id).toBe("other-subtypes");
  });

  it("reads card-text symbols as words", () => {
    expect(searchGlossary("click").map((entry) => entry.id)).toContain("purge");
  });

  it("finds nothing for a word no entry uses", () => {
    expect(searchGlossary("zebra")).toEqual([]);
  });
});

interface Overrides {
  viewer?: Side;
  active?: Side;
  corp?: Partial<PlayerView["corp"]>;
  runner?: Partial<PlayerView["runner"]>;
  runCredits?: number;
  cards?: Record<string, { code: string | null }>;
}

function tableView({ viewer = "runner", active = "runner", corp = {}, runner = {}, runCredits, cards = {} }: Overrides = {}): PlayerView {
  return {
    viewer,
    turn: { activePlayer: active, turnNumber: 2, phase: "action" },
    run: runCredits === undefined ? null : { runCredits },
    corp: { credits: 5, clicks: 0, tags: 0, agendaPoints: 0, badPublicity: 0, ...corp },
    runner: { credits: 5, clicks: 4, tags: 0, agendaPoints: 0, link: 0, memoryUnits: { available: 4, used: 0 }, ...runner },
    cards,
  } as unknown as PlayerView;
}

describe("credits tip", () => {
  it("counts your credits and says what they pay for on your side", () => {
    expect(creditsTip(tableView({ runner: { credits: 1 } }), "runner")).toBe(
      "You have 1 credit. Credits pay for installing and playing cards, using icebreakers and trashing cards you access."
    );
    expect(creditsTip(tableView({ viewer: "corp" }), "corp")).toBe(
      "You have 5 credits. Credits pay for installing and playing cards, rezzing cards and advancing them."
    );
  });

  it("names the opponent, and mentions the gain-a-credit shortcut only when it's offered", () => {
    expect(creditsTip(tableView({ viewer: "corp" }), "runner")).toContain("The Runner has 5 credits.");
    expect(creditsTip(tableView({ viewer: "corp" }), "runner")).toContain("the Runner accesses");
    expect(creditsTip(tableView(), "runner", true)).toMatch(/Press to gain 1 credit for a click\.$/);
    expect(creditsTip(tableView(), "runner")).not.toContain("Press");
  });
});

describe("clicks tip", () => {
  it("counts clicks left on your turn and points at End Turn", () => {
    expect(clicksTip(tableView({ runner: { clicks: 3 } }), "runner")).toBe(
      "You have 3 of 4 clicks left this turn. Clicks are actions: drawing, gaining a credit, installing, playing an event and making a run each cost one. End Turn spends any left on credits."
    );
  });

  it("says when none are left, without the End Turn hint", () => {
    const tip = clicksTip(tableView({ runner: { clicks: 0 } }), "runner");
    expect(tip).toMatch(/^No clicks left this turn\./);
    expect(tip).not.toContain("End Turn");
  });

  it("counts past the base when a card grants extra clicks", () => {
    expect(clicksTip(tableView({ runner: { clicks: 5 } }), "runner")).toMatch(/^You have 5 of 5 clicks left/);
  });

  it("off turn, says how many each side gets", () => {
    expect(clicksTip(tableView({ viewer: "runner", active: "corp" }), "runner")).toMatch(/^You get 4 clicks at the start of your turn\./);
    expect(clicksTip(tableView({ viewer: "runner", active: "runner" }), "corp")).toMatch(
      /^The Corp gets 3 clicks at the start of their turn\. .*advancing a card each cost one\.$/
    );
  });

  it("doesn't offer End Turn on the opponent's readout", () => {
    expect(clicksTip(tableView({ viewer: "runner", active: "corp", corp: { clicks: 2 } }), "corp")).toMatch(
      /^The Corp has 2 of 3 clicks left this turn\.[^]*one\.$/
    );
  });
});

describe("agenda tip", () => {
  it("counts toward 7 and says how each side gets points", () => {
    expect(agendaTip(tableView({ viewer: "corp", corp: { agendaPoints: 2 } }), "corp")).toBe(
      "You have 2 of 7 agenda points. You score agendas by advancing them. The first to 7 wins."
    );
    expect(agendaTip(tableView({ viewer: "corp" }), "runner")).toBe(
      "The Runner has 0 of 7 agenda points. The Runner steals agendas by accessing them on runs. The first to 7 wins."
    );
  });
});

describe("memory tip", () => {
  it("counts free MU and explains making room", () => {
    expect(memoryTip(tableView({ runner: { memoryUnits: { available: 4, used: 2 } } }))).toBe(
      "2 of 4 memory units (MU) free. Each installed program uses its MU cost. Installing a program without enough free MU means trashing programs to make room."
    );
    expect(memoryTip(tableView({ runner: { memoryUnits: { available: 5, used: 5 } } }))).toMatch(/^No memory units \(MU\) free: all 5 are in use\./);
  });
});

describe("tags tip", () => {
  it("tells a tagged Runner the risk and the way out", () => {
    expect(tagsTip(tableView({ runner: { tags: 1 } }), "runner")).toBe(
      "You have 1 tag. While you're tagged, the Corp can spend a click and 2c to trash one of your resources. On your turn, remove a tag for a click and 2c."
    );
    expect(tagsTip(tableView(), "runner")).toBe("You have no tags. While you have one, the Corp can spend a click and 2c to trash one of your resources.");
  });

  it("tells the Corp what a tag on the Runner lets it do", () => {
    expect(tagsTip(tableView({ viewer: "corp", runner: { tags: 3 } }), "runner")).toBe(
      "The Runner has 3 tags. While they're tagged, you can spend a click and 2c to trash one of their resources. They can remove a tag for a click and 2c."
    );
  });

  it("says tags on the Corp only matter to cards", () => {
    expect(tagsTip(tableView({ corp: { tags: 2 } }), "corp")).toBe(
      "The Corp has 2 tags. Tags on the Corp do nothing on their own; only cards that mention them care."
    );
  });
});

describe("link, bad publicity and run credits tips", () => {
  it("explains link in a trace from either seat", () => {
    expect(linkTip(tableView({ runner: { link: 1 } }))).toBe("You have 1 link. In a trace, link adds to your strength, along with the credits you spend.");
    expect(linkTip(tableView({ viewer: "corp", runner: { link: 2 } }))).toBe(
      "The Runner has 2 link. In a trace, link adds to the Runner's strength, along with the credits they spend."
    );
  });

  it("explains bad publicity from either seat", () => {
    expect(badPublicityTip(tableView({ viewer: "corp" }))).toBe(
      "You have no bad publicity. Each point gives the Runner 1 credit to spend during each of their runs."
    );
    expect(badPublicityTip(tableView({ viewer: "runner", corp: { badPublicity: 2 } }))).toBe(
      "The Corp has 2 bad publicity. Each point gives you 1 credit to spend during each of your runs."
    );
  });

  it("says run credits are lost when the run ends", () => {
    expect(runCreditsTip(tableView({ runCredits: 5 }))).toBe("5 credits you can spend only during this run. Any left are lost when it ends.");
    expect(runCreditsTip(tableView({ viewer: "corp", runCredits: 1 }))).toBe(
      "1 credit the Runner can spend only during this run. Any left are lost when it ends."
    );
  });
});

describe("scored agenda tip", () => {
  // 30036 is Luminal Transubstantiation, a 2-point agenda.
  const cards = { a: { code: "30036" }, hidden: { code: null } };

  it("names who scored or stole it and its points", () => {
    const corpView = tableView({ viewer: "corp", cards });
    expect(scoredAgendaTip(corpView, "corp", "a" as InstanceId)).toBe("You scored Luminal Transubstantiation: 2 agenda points toward 7.");
    expect(scoredAgendaTip(corpView, "runner", "a" as InstanceId)).toBe("The Runner stole Luminal Transubstantiation: 2 agenda points toward 7.");
  });

  it("gives nothing for a card it can't see", () => {
    expect(scoredAgendaTip(tableView({ cards }), "corp", "hidden" as InstanceId)).toBeNull();
  });
});
