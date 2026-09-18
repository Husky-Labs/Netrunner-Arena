import type { CardCode } from "@netrunner/data";
import type { InstanceId, PlayerView, ServerId } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { describeEvent } from "./eventText";
import {
  accessedTrashCost,
  aiPlaybackLabel,
  breakerStrength,
  cardActionLabel,
  describeAction,
  elapsedLabel,
  emptyDrawWarning,
  installChoiceLabel,
  installMenuDetail,
  mulliganPromptText,
  handPickText,
  promptOptionLabels,
  installTrashes,
  targetCaption,
  runnerCreditsLabel,
  turnControlsHeading,
  turnPillText,
} from "./labels";

describe("History timestamps", () => {
  it.each([
    [0, "0:00"],
    [999, "0:00"],
    [65_000, "1:05"],
    [59 * 60_000 + 59_999, "59:59"],
    [3_600_000, "1:00:00"],
    [3_600_000 + 9 * 60_000 + 7_000, "1:09:07"],
  ])("shows %i ms as %s", (ms, text) => {
    expect(elapsedLabel(ms)).toBe(text);
  });
});

describe("empty deck draw warning", () => {
  function deckView(viewer: "corp" | "runner", cards: number): PlayerView {
    const pile = Array.from({ length: cards }, (_, i) => `c-${i}`);
    return { viewer, corp: { rd: pile }, runner: { stack: pile } } as unknown as PlayerView;
  }

  it("warns the Runner that drawing from an empty stack gets nothing", () => {
    expect(emptyDrawWarning(deckView("runner", 0))).toBe("your stack is empty");
    expect(emptyDrawWarning(deckView("runner", 1))).toBeNull();
  });

  it("warns the Corp that drawing from an empty R&D loses", () => {
    expect(emptyDrawWarning(deckView("corp", 0))).toBe("R&D is empty: drawing loses");
    expect(emptyDrawWarning(deckView("corp", 1))).toBeNull();
  });
});

const ACCESSED = "c-accessed" as InstanceId;

const CARNIVORE = "c-carnivore" as InstanceId;

function accessView(code: string | null): PlayerView {
  return {
    cards: { [ACCESSED]: { id: ACCESSED, code }, [CARNIVORE]: { id: CARNIVORE, code: "30003" } },
    runner: { rig: { programs: [], hardware: [CARNIVORE], resources: [] } },
    pendingPrompt: { player: "runner", kind: "access-trash-decision", options: ["trash", "skip"], min: 1, max: 1, source: ACCESSED },
  } as unknown as PlayerView;
}

describe("Trojan install labels", () => {
  const TROJAN = "c-tranquilizer" as InstanceId;
  const TITHE = "c-tithe" as InstanceId;
  const HIDDEN = "c-hidden" as InstanceId;
  const SOLO = "c-solo" as InstanceId;

  function hostView(): PlayerView {
    return {
      cards: {
        [TROJAN]: { id: TROJAN, code: "30017" as CardCode },
        [TITHE]: { id: TITHE, code: "30073" as CardCode },
        [HIDDEN]: { id: HIDDEN, code: null },
        [SOLO]: { id: SOLO, code: null },
      },
      corp: {
        servers: {
          hq: { kind: "hq", remoteId: null, ice: [HIDDEN, TITHE], root: [] },
          "remote-0": { kind: "remote", remoteId: "remote-0", ice: [SOLO], root: [] },
        },
      },
    } as unknown as PlayerView;
  }

  it("names the host ice, its server and its position so each option is distinct", () => {
    const view = hostView();
    expect(describeAction(view, { type: "click-install", cardId: TROJAN, hostTarget: TITHE })).toBe("Install Tranquilizer on Tithe (HQ, outermost)");
    expect(describeAction(view, { type: "click-install", cardId: TROJAN, hostTarget: HIDDEN })).toBe(
      "Install Tranquilizer on unrezzed ice (HQ, 2nd from outside)"
    );
  });

  it("leaves the position off when the server has a single piece of ice", () => {
    expect(describeAction(hostView(), { type: "click-install", cardId: TROJAN, hostTarget: SOLO })).toBe("Install Tranquilizer on unrezzed ice (Remote 1)");
  });

  it("captions the host shown beside the card menu", () => {
    expect(targetCaption(hostView(), HIDDEN, false)).toBe("Goes on unrezzed ice (HQ, 2nd from outside)");
  });
});

describe("what an install trashes, for marking it on the table", () => {
  const OFFWORLD = "c-offworld" as InstanceId;
  const NICO = "c-nico" as InstanceId;
  const TITHE = "c-tithe" as InstanceId;
  const REMOTE = "remote-0" as ServerId;
  const view = {
    cards: {
      [OFFWORLD]: { id: OFFWORLD, code: "30067" as CardCode },
      [NICO]: { id: NICO, code: "30037" as CardCode },
      [TITHE]: { id: TITHE, code: "30073" as CardCode },
    },
    corp: { servers: { [REMOTE]: { kind: "remote", remoteId: REMOTE, ice: [], root: [NICO] } } },
  } as unknown as PlayerView;

  it("names the asset an agenda replaces, and nothing for a new remote or for ice", () => {
    expect(installTrashes(view, { type: "click-install", cardId: OFFWORLD, destination: { serverId: REMOTE } })).toBe(NICO);
    expect(installTrashes(view, { type: "click-install", cardId: OFFWORLD, destination: { newRemote: true } })).toBeNull();
    expect(installTrashes(view, { type: "click-install", cardId: TITHE, destination: { serverId: REMOTE } })).toBeNull();
  });

  it("captions the card an install trashes", () => {
    expect(targetCaption(view, NICO, true)).toBe("Trashes Nico Campaign (Remote 1)");
  });
});

describe("icebreaker strength on the table", () => {
  const ECHELON = "c-echelon" as InstanceId;
  const CLEAVER = "c-cleaver" as InstanceId;
  const LEECH = "c-leech" as InstanceId;

  function rigView(strengthBoosts: Record<string, number> | null): PlayerView {
    return {
      cards: {
        [ECHELON]: { id: ECHELON, code: "30025" as CardCode, zone: { kind: "rig-program" } },
        [CLEAVER]: { id: CLEAVER, code: "30006" as CardCode, zone: { kind: "rig-program" } },
        [LEECH]: { id: LEECH, code: "30008" as CardCode, zone: { kind: "rig-program" } },
      },
      runner: { rig: { programs: [ECHELON, CLEAVER, LEECH], hardware: [], resources: [] } },
      run: strengthBoosts ? { strengthBoosts } : null,
    } as unknown as PlayerView;
  }

  it("counts Echelon's +1 for each installed icebreaker, and this run's boosts", () => {
    expect(breakerStrength(rigView(null), ECHELON)).toBe(2);
    expect(breakerStrength(rigView({ [ECHELON]: 2 }), ECHELON)).toBe(4);
    expect(breakerStrength(rigView(null), CLEAVER)).toBe(3);
  });

  it("has no strength to show for a program that isn't an icebreaker", () => {
    expect(breakerStrength(rigView(null), LEECH)).toBeNull();
  });
});

describe("basic action and turn labels", () => {
  it("says a purge costs 3 clicks, not all of them", () => {
    expect(describeAction({} as PlayerView, { type: "click-purge" })).toBe("Purge virus counters (3 clicks)");
  });

  it("says when the Corp may trash a resource, and its price, in plain words", () => {
    const TELEWORK = "c-telework" as InstanceId;
    const view = { cards: { [TELEWORK]: { id: TELEWORK, code: "30027" as CardCode } } } as unknown as PlayerView;
    const action = { type: "click-trash-resource", targetId: TELEWORK } as const;
    expect(describeAction(view, action)).toBe("Trash Telework Contract (Runner is tagged) · 2c");
    expect(cardActionLabel(view, action, null)).toEqual({ title: "Trash", detail: "Runner is tagged · 2c" });
  });

  it("tells the player to dismiss their result when that's what the AI's turn is waiting on", () => {
    expect(aiPlaybackLabel("Rez Tithe (1c)", false)).toBe("Rez Tithe (1c)");
    expect(aiPlaybackLabel(null, false)).toBe("thinking…");
    expect(aiPlaybackLabel("Rez Tithe (1c)", true)).toBe("Dismiss the result to continue");
  });
});

describe("Corp install labels", () => {
  const OFFWORLD = "c-offworld" as InstanceId;
  const NICO = "c-nico" as InstanceId;
  const MANEGARM = "c-manegarm" as InstanceId;
  const REMOTE = "remote-0" as ServerId;

  const installView = {
    cards: {
      [OFFWORLD]: { id: OFFWORLD, code: "30067" as CardCode },
      [NICO]: { id: NICO, code: "30037" as CardCode },
      [MANEGARM]: { id: MANEGARM, code: "30042" as CardCode },
    },
    corp: { servers: { [REMOTE]: { kind: "remote", remoteId: REMOTE, ice: [], root: [NICO] } } },
  } as unknown as PlayerView;

  it("says when installing an agenda or asset trashes the one already in the remote", () => {
    expect(describeAction(installView, { type: "click-install", cardId: OFFWORLD, destination: { serverId: REMOTE } })).toBe(
      "Install Offworld Office in Remote 1, trashing Nico Campaign"
    );
  });

  it("says nothing about trashing for an upgrade, which fits beside it", () => {
    expect(describeAction(installView, { type: "click-install", cardId: MANEGARM, destination: { serverId: REMOTE } })).toBe(
      "Install Manegarm Skunkworks in Remote 1"
    );
  });
});

describe("unique card labels (CR §10.1.1)", () => {
  const OLD_COOKBOOK = "c-cookbook-old" as InstanceId;
  const NEW_COOKBOOK = "c-cookbook-new" as InstanceId;
  const LEECH = "c-leech" as InstanceId;
  const OLD_MANEGARM = "c-manegarm-old" as InstanceId;
  const NEW_MANEGARM = "c-manegarm-new" as InstanceId;

  const uniqueView = {
    cards: {
      [OLD_COOKBOOK]: { id: OLD_COOKBOOK, code: "30009" as CardCode, rezzed: false },
      [NEW_COOKBOOK]: { id: NEW_COOKBOOK, code: "30009" as CardCode, rezzed: false },
      [LEECH]: { id: LEECH, code: "30008" as CardCode, rezzed: false },
      [OLD_MANEGARM]: { id: OLD_MANEGARM, code: "30042" as CardCode, rezzed: true },
      [NEW_MANEGARM]: { id: NEW_MANEGARM, code: "30042" as CardCode, rezzed: false },
    },
    corp: {
      servers: {
        "remote-0": { kind: "remote", remoteId: "remote-0", ice: [], root: [OLD_MANEGARM] },
        "remote-1": { kind: "remote", remoteId: "remote-1", ice: [], root: [NEW_MANEGARM] },
      },
      scoreArea: [],
    },
    runner: { rig: { programs: [], hardware: [], resources: [OLD_COOKBOOK] } },
  } as unknown as PlayerView;

  it("says when installing a unique card trashes the installed copy", () => {
    expect(describeAction(uniqueView, { type: "click-install", cardId: NEW_COOKBOOK })).toBe("Install Cookbook, trashing the installed copy");
    expect(cardActionLabel(uniqueView, { type: "click-install", cardId: NEW_COOKBOOK }, 0)).toEqual({
      title: "Install",
      detail: "trashing the installed copy · free",
    });
    expect(describeAction(uniqueView, { type: "click-install", cardId: LEECH })).toBe("Install Leech");
  });

  it("says when rezzing a unique card trashes the rezzed copy", () => {
    expect(describeAction(uniqueView, { type: "rez", cardId: NEW_MANEGARM })).toMatch(/^Rez Manegarm Skunkworks \(\d+c\), trashing the rezzed copy$/);
    expect(cardActionLabel(uniqueView, { type: "rez", cardId: NEW_MANEGARM }, null).detail).toMatch(/trashing the rezzed copy$/);
  });

  it("logs why the older copy was trashed", () => {
    expect(describeEvent(uniqueView, { kind: "trashed", side: "runner", cardId: OLD_COOKBOOK, by: "runner", unique: true })).toBe(
      "Cookbook was trashed: only one copy of a unique card can be active."
    );
  });
});

describe("card menu button labels", () => {
  const ICE = "c-tithe" as InstanceId;
  const TROJAN = "c-tranquilizer" as InstanceId;
  const OFFWORLD = "c-offworld" as InstanceId;
  const NICO = "c-nico" as InstanceId;
  const OUTER = "c-outer" as InstanceId;
  const INNER = "c-inner" as InstanceId;
  const TELEWORK = "c-telework" as InstanceId;
  const FERMENTER = "c-fermenter" as InstanceId;
  const SPIN = "c-spin" as InstanceId;
  const REMOTE = "remote-0" as ServerId;

  const view = {
    cards: {
      [SPIN]: { id: SPIN, code: "30053" as CardCode },
      [ICE]: { id: ICE, code: "30073" as CardCode },
      [TROJAN]: { id: TROJAN, code: "30017" as CardCode },
      [OFFWORLD]: { id: OFFWORLD, code: "30067" as CardCode },
      [NICO]: { id: NICO, code: "30037" as CardCode },
      [OUTER]: { id: OUTER, code: null },
      [INNER]: { id: INNER, code: null },
      [TELEWORK]: { id: TELEWORK, code: "30027" as CardCode },
      [FERMENTER]: { id: FERMENTER, code: "30007" as CardCode },
    },
    corp: {
      servers: {
        hq: { kind: "hq", remoteId: null, ice: [INNER, OUTER], root: [] },
        [REMOTE]: { kind: "remote", remoteId: REMOTE, ice: [], root: [NICO] },
      },
      scoreArea: [],
    },
    runner: { rig: { programs: [], hardware: [], resources: [] } },
  } as unknown as PlayerView;

  it("puts where an ice goes and its price in the detail, since the header already names the card", () => {
    expect(cardActionLabel(view, { type: "click-install", cardId: ICE, destination: { serverId: "hq" } }, 0)).toEqual({
      title: "Install",
      detail: "on HQ · free",
    });
    expect(cardActionLabel(view, { type: "click-install", cardId: ICE, destination: { newRemote: true } }, 2)).toEqual({
      title: "Install",
      detail: "on a new remote · 2c",
    });
  });

  it("installs other Corp cards in a server, and says what that trashes", () => {
    expect(cardActionLabel(view, { type: "click-install", cardId: OFFWORLD, destination: { serverId: REMOTE } }, 0)).toEqual({
      title: "Install",
      detail: "in Remote 1, trashing Nico Campaign · free",
    });
  });

  it("names the host ice for a Trojan", () => {
    expect(cardActionLabel(view, { type: "click-install", cardId: TROJAN, hostTarget: INNER }, 1)).toEqual({
      title: "Install",
      detail: "on unrezzed ice (HQ, 2nd from outside) · 1c",
    });
  });

  it("shows just the price for a card with one place to go, and nothing when the price isn't known", () => {
    expect(cardActionLabel(view, { type: "click-install", cardId: TELEWORK }, 1)).toEqual({ title: "Install", detail: "1c" });
    expect(cardActionLabel(view, { type: "click-install", cardId: TELEWORK }, null)).toEqual({ title: "Install", detail: undefined });
  });

  it("leads each place in the install list with where the card goes", () => {
    expect(installChoiceLabel(view, { type: "click-install", cardId: ICE, destination: { serverId: "hq" } })).toBe("HQ");
    expect(installChoiceLabel(view, { type: "click-install", cardId: ICE, destination: { newRemote: true } })).toBe("New remote");
    expect(installChoiceLabel(view, { type: "click-install", cardId: OFFWORLD, destination: { serverId: REMOTE } })).toBe("Remote 1, trashing Nico Campaign");
    expect(installChoiceLabel(view, { type: "click-install", cardId: TROJAN, hostTarget: INNER })).toBe("Unrezzed ice (HQ, 2nd from outside)");
  });

  it("sums up the install list on its button: how many places and their price range", () => {
    expect(installMenuDetail([0, 0, 0, 0, 0])).toBe("5 places · free");
    expect(installMenuDetail([0, 1, 2])).toBe("3 places · 0–2c");
    expect(installMenuDetail([null, null, null])).toBe("3 places");
  });

  it("gives a rez its cost and an ability its text and costs", () => {
    expect(cardActionLabel(view, { type: "rez", cardId: ICE }, null)).toEqual({ title: "Rez", detail: "1c" });
    expect(cardActionLabel(view, { type: "rez", cardId: SPIN }, null)).toEqual({ title: "Rez", detail: "free" });
    expect(cardActionLabel(view, { type: "use-ability", cardId: TELEWORK, abilityIndex: 0 }, null)).toEqual({
      title: "Use",
      detail: "Take 3 credits from here · 1 click",
    });
    expect(cardActionLabel(view, { type: "use-ability", cardId: FERMENTER, abilityIndex: 0 }, null)).toEqual({
      title: "Use",
      detail: "Gain 2 credits for each hosted virus counter · 1 click, trash this",
    });
    expect(cardActionLabel(view, { type: "click-advance", cardId: NICO }, null)).toEqual({ title: "Advance", detail: undefined });
  });
});

describe("trash decision labels", () => {
  it("puts the accessed card's trash cost on the button", () => {
    const view = accessView("30037"); // Nico Campaign, trash cost 2
    expect(accessedTrashCost(view)).toBe(2);
    expect(describeAction(view, { type: "resolve-prompt", optionId: "trash" })).toBe("Pay 2c to trash");
  });

  it("falls back to a plain label when the card can't be seen", () => {
    const view = accessView(null);
    expect(accessedTrashCost(view)).toBeNull();
    expect(describeAction(view, { type: "resolve-prompt", optionId: "trash" })).toBe("Pay to trash");
  });

  it("counts the run's own credits in what the Runner has, while the button still prices the cost", () => {
    const view = { ...accessView("30037"), runner: { credits: 0 }, run: { runCredits: 5 } } as unknown as PlayerView;
    expect(runnerCreditsLabel(view)).toBe("0c + 5c for this run");
    expect(describeAction(view, { type: "resolve-prompt", optionId: "trash" })).toBe("Pay 2c to trash");
  });

  it("shows just the credit pool when the run has no credits of its own", () => {
    expect(runnerCreditsLabel({ runner: { credits: 3 }, run: null } as unknown as PlayerView)).toBe("3c");
  });

  it("names the Carnivore option instead of a generic Choose", () => {
    expect(describeAction(accessView("30037"), { type: "resolve-prompt", optionId: "trash-with-ability" })).toBe(
      "Trash with Carnivore (2 cards from your grip)"
    );
  });
});

describe("mulligan labels", () => {
  const mulliganView = {
    viewer: "runner",
    cards: {},
    pendingPrompt: { player: "runner", kind: "mulligan", options: ["keep", "mulligan"], min: 1, max: 1, source: null },
  } as unknown as PlayerView;

  it("names the two answers", () => {
    expect(describeAction(mulliganView, { type: "resolve-prompt", optionId: "keep" })).toBe("Keep hand");
    expect(describeAction(mulliganView, { type: "resolve-prompt", optionId: "mulligan" })).toBe("Mulligan");
  });

  it("says where a mulligan shuffles the hand", () => {
    expect(mulliganPromptText("corp")).toEqual({
      heading: "Your opening hand",
      detail: "Keep it, or take a mulligan: shuffle it into R&D and draw 5 new cards. You must keep the new hand.",
    });
    expect(mulliganPromptText("runner").detail).toContain("shuffle it into your stack");
  });

  it("counts a discard to hand size's picks toward what it owes", () => {
    const discard = { kind: "discard", limit: 3, exact: true, cardAction: null } as const;
    expect(handPickText(discard, 1)).toEqual({
      heading: "Discard 3 cards: you're over your maximum hand size.",
      hint: "Click cards in your hand to pick them (1 of 3 picked).",
      button: "Pick 2 more",
    });
    expect(handPickText({ ...discard, limit: 1 }, 1)).toEqual({
      heading: "Discard 1 card: you're over your maximum hand size.",
      hint: "Click a picked card to put it back.",
      button: "Discard 1 card",
    });
    expect(handPickText({ ...discard, kind: "grip-cost", limit: 2, costOf: "Carnivore" }, 2)).toMatchObject({
      heading: "Carnivore: trash 2 cards from your grip.",
      button: "Trash 2 cards",
    });
  });

  it("names a choice from HQ by what happens to the picked cards", () => {
    const serum = { kind: "choose", limit: 5, exact: false, cardAction: "trash" } as const;
    expect(handPickText(serum, 0)).toEqual({ heading: null, hint: "Click cards in your hand to pick them.", button: "Pick a card" });
    expect(handPickText(serum, 2)).toEqual({ heading: null, hint: "Click cards in your hand to pick them (2 picked).", button: "Trash 2 cards" });
    expect(handPickText({ ...serum, limit: 2, cardAction: "moveToRD" }, 2)).toMatchObject({
      hint: "Click a picked card to put it back.",
      button: "Shuffle 2 cards into R&D",
    });
    expect(handPickText({ ...serum, limit: 1, cardAction: "install" }, 1).button).toBe("Choose 1 card");
  });

  it("logs whether each player took a mulligan", () => {
    expect(describeEvent(mulliganView, { kind: "hand-kept", side: "corp" })).toBe("The Corp kept their opening hand.");
    expect(describeEvent(mulliganView, { kind: "mulligan-taken", side: "runner" })).toBe("You took a mulligan and drew a new opening hand.");
  });
});

describe("access order labels", () => {
  const VAULT = "c-vault" as InstanceId;
  const HIDDEN = "c-hidden-root" as InstanceId;
  const orderView = {
    cards: {
      [VAULT]: { id: VAULT, code: "30066" as CardCode, zone: { kind: "server-root", serverId: "hq" } },
      [HIDDEN]: { id: HIDDEN, code: null, zone: { kind: "server-root", serverId: "hq" } },
    },
    pendingPrompt: {
      player: "runner",
      kind: "access-order",
      options: [
        { id: VAULT, label: "Access a card in the root" },
        { id: HIDDEN, label: "Access a card in the root" },
        { id: "deck", label: "Access a random card from HQ" },
      ],
      min: 1,
      max: 1,
      source: null,
      text: "Choose the next card to access",
    },
  } as unknown as PlayerView;

  it("names a root card the Runner can see, and the server it's in", () => {
    expect(describeAction(orderView, { type: "resolve-prompt", optionId: VAULT })).toBe("Access Malapert Data Vault in the root of HQ");
  });

  it("doesn't name a root card the Runner can't see", () => {
    expect(describeAction(orderView, { type: "resolve-prompt", optionId: HIDDEN })).toBe("Access a card in the root of HQ");
  });

  it("says which card of the central comes next", () => {
    expect(describeAction(orderView, { type: "resolve-prompt", optionId: "deck" })).toBe("Access a random card from HQ");
  });
});

describe("prompt option names", () => {
  const BRAN_HQ = "c-bran-hq" as InstanceId;
  const BRAN_RD_1 = "c-bran-rd-1" as InstanceId;
  const BRAN_RD_2 = "c-bran-rd-2" as InstanceId;
  const HEDGE_RD = "c-hedge-rd" as InstanceId;
  const SMARTWARE = "c-smartware" as InstanceId;
  const GAMBLE_1 = "c-gamble-1" as InstanceId;
  const GAMBLE_2 = "c-gamble-2" as InstanceId;
  const NICO = "c-nico" as InstanceId;
  const TITHE = "c-tithe" as InstanceId;

  const cards = {
    [BRAN_HQ]: { id: BRAN_HQ, code: "30039" as CardCode, zone: { kind: "hq" } },
    [BRAN_RD_1]: { id: BRAN_RD_1, code: "30039" as CardCode, zone: { kind: "rd" } },
    [BRAN_RD_2]: { id: BRAN_RD_2, code: "30039" as CardCode, zone: { kind: "rd" } },
    [HEDGE_RD]: { id: HEDGE_RD, code: "30075" as CardCode, zone: { kind: "rd" } },
    [SMARTWARE]: { id: SMARTWARE, code: "30033" as CardCode, zone: { kind: "rig-resource" } },
    [GAMBLE_1]: { id: GAMBLE_1, code: "30030" as CardCode, zone: { kind: "grip" } },
    [GAMBLE_2]: { id: GAMBLE_2, code: "30030" as CardCode, zone: { kind: "grip" } },
    [NICO]: { id: NICO, code: "30037" as CardCode, zone: { kind: "server-root", serverId: "remote-0" } },
    [TITHE]: { id: TITHE, code: "30073" as CardCode, zone: { kind: "server-ice", serverId: "remote-0" } },
    [CARNIVORE]: { id: CARNIVORE, code: "30003" as CardCode, zone: { kind: "rig-hardware" } },
  };
  /** What a card on the table or in the hand is named: its title (`CardView`). */
  const tableNames = new Set(["Brân 1.0", "Hedge Fund", "Smartware Distributor", "Sure Gamble", "Nico Campaign", "Tithe"]);

  function promptView(viewer: "corp" | "runner", prompt: Record<string, unknown>): PlayerView {
    return {
      viewer,
      cards,
      corp: { servers: {} },
      runner: { credits: 5, rig: { programs: [], hardware: [CARNIVORE], resources: [] } },
      run: null,
      pendingPrompt: { player: viewer, min: 1, max: 1, source: null, ...prompt },
    } as unknown as PlayerView;
  }
  const choose = (...ids: string[]) => ids.map((optionId) => ({ type: "resolve-prompt", optionId }) as const);

  function expectDistinct(labels: string[]) {
    expect(new Set(labels).size).toBe(labels.length);
    for (const label of labels) expect(tableNames.has(label)).toBe(false);
  }

  it("names an R&D search's cards apart from the same card in HQ, and numbers copies", () => {
    const view = promptView("corp", {
      kind: "choose-card",
      options: [
        { id: BRAN_RD_1, label: "Brân 1.0" },
        { id: HEDGE_RD, label: "Hedge Fund" },
        { id: BRAN_RD_2, label: "Brân 1.0" },
        { id: "done", label: "Done" },
      ],
    });
    const labels = promptOptionLabels(view, choose(BRAN_RD_1, HEDGE_RD, BRAN_RD_2, "done"));
    expect(labels).toEqual(["Choose Brân 1.0 (in R&D, 1 of 2)", "Choose Hedge Fund (in R&D)", "Choose Brân 1.0 (in R&D, 2 of 2)", "Done"]);
    expectDistinct(labels);
  });

  it("says a card from HQ is in HQ, so it isn't named like the hand card itself", () => {
    const view = promptView("corp", { kind: "choose-card", options: [{ id: BRAN_HQ, label: "Brân 1.0" }] });
    expect(promptOptionLabels(view, choose(BRAN_HQ))).toEqual(["Choose Brân 1.0 (in HQ)"]);
  });

  it("names an installed card as a choice, not as the card", () => {
    const view = promptView("runner", { kind: "choose-card", options: [{ id: SMARTWARE, label: "Smartware Distributor" }] });
    expect(promptOptionLabels(view, choose(SMARTWARE))).toEqual(["Choose Smartware Distributor (installed)"]);
  });

  it("keeps a server the label already names instead of saying it twice", () => {
    const view = promptView("corp", {
      kind: "choose-card",
      options: [
        { id: TITHE, label: "Tithe" },
        { id: NICO, label: "Nico Campaign" },
      ],
    });
    const labels = promptOptionLabels(view, choose(TITHE, NICO));
    expect(labels).toEqual(["Choose Tithe (Remote 1)", "Choose Nico Campaign (Remote 1)"]);
    expectDistinct(labels);
  });

  it("tells two copies apart in a discard down to hand size", () => {
    const view = promptView("runner", { kind: "discard-to-hand-size", options: [GAMBLE_1, GAMBLE_2] });
    const labels = promptOptionLabels(view, choose(GAMBLE_1, GAMBLE_2));
    expect(labels).toEqual(["Discard Sure Gamble (in your grip, 1 of 2)", "Discard Sure Gamble (in your grip, 2 of 2)"]);
    expectDistinct(labels);
  });

  it("names the accessed card on each trash decision", () => {
    const view = { ...promptView("runner", { kind: "access-trash-decision", options: ["trash", "skip", "trash-with-ability"], source: NICO }) } as PlayerView;
    const labels = promptOptionLabels(view, choose("trash", "skip", "trash-with-ability"));
    expect(labels).toEqual(["Pay 2c to trash Nico Campaign", "Do not trash Nico Campaign", "Trash Nico Campaign with Carnivore (2 cards from your grip)"]);
    expectDistinct(labels);
  });

  it("leaves options that aren't cards as they are, numbering any that repeat", () => {
    const view = promptView("runner", {
      kind: "effect-choice",
      options: [
        { id: "a", label: "Gain 2 credits" },
        { id: "b", label: "Draw 1 card" },
        { id: "c", label: "Gain 2 credits" },
      ],
    });
    expect(promptOptionLabels(view, [...choose("a", "b", "c"), { type: "resolve-prompt", optionId: null }])).toEqual([
      "Gain 2 credits (1 of 2)",
      "Draw 1 card",
      "Gain 2 credits (2 of 2)",
      "Decline",
    ]);
  });
});

describe("action labels", () => {
  it("spells out the credit instead of a raw token", () => {
    expect(describeAction({} as PlayerView, { type: "click-credit" })).toBe("Gain 1 credit");
  });

  it("offers End turn in the scoring window after the last click, and heads the buttons to say so", () => {
    expect(describeAction({} as PlayerView, { type: "pass" })).toBe("End turn");
    expect(turnControlsHeading([{ type: "pass" }])).toBe("Score an agenda or end your turn");
    expect(turnControlsHeading([{ type: "click-credit" }, { type: "click-draw" }])).toBe("Choose an action");
  });

  // #115: the pill followed whoever was deciding, so the Corp AI rezzing ice
  // during the Runner's own run announced "Corp's turn".
  it("names whose turn it is, even while the opponent decides something inside it", () => {
    const turnOf = (activePlayer: "corp" | "runner") => ({ turn: { activePlayer } }) as unknown as PlayerView;
    expect(turnPillText(turnOf("corp"), "runner")).toBe("Corp's turn");
    expect(turnPillText(turnOf("runner"), "corp")).toBe("Runner's turn");
    expect(turnPillText(turnOf("runner"), "runner")).toBe("Your turn");
    expect(turnPillText(turnOf("corp"), "corp")).toBe("Your turn");
  });

  it("says whether Continue leads to more ice or to the server", () => {
    const inMovement = (approachIndex: number) => ({ run: { phase: "movement", approachIndex } }) as unknown as PlayerView;
    expect(describeAction(inMovement(1), { type: "continue-movement" })).toBe("Continue to the next ice");
    expect(describeAction(inMovement(0), { type: "continue-movement" })).toBe("Continue to the server");
  });

  it("prices a break with its discount applied", () => {
    const MARJANAH = "c-marjanah" as InstanceId;
    const afterRun = (made: boolean) =>
      ({ cards: { [MARJANAH]: { id: MARJANAH, code: "30016" as CardCode } }, runner: { madeSuccessfulRunThisTurn: made } }) as unknown as PlayerView;
    const action = { type: "break-subroutines", breakerId: MARJANAH, abilityIndex: 0 } as const;
    expect(describeAction(afterRun(false), action)).toBe("Break 1 subroutine with Marjanah (2c)");
    expect(describeAction(afterRun(true), action)).toBe("Break 1 subroutine with Marjanah (1c)");
  });
});

describe("installing a program over full memory", () => {
  const MARJANAH = "c-marjanah" as InstanceId;
  const CLEAVER = "c-cleaver" as InstanceId;
  const TELEWORK = "c-telework" as InstanceId;

  function memoryView(used: number): PlayerView {
    return {
      cards: {
        [MARJANAH]: { id: MARJANAH, code: "30016" as CardCode, zone: { kind: "grip" } },
        [CLEAVER]: { id: CLEAVER, code: "30006" as CardCode, zone: { kind: "rig-program" } },
        [TELEWORK]: { id: TELEWORK, code: "30027" as CardCode, zone: { kind: "grip" } },
      },
      corp: { servers: {} },
      runner: { memoryUnits: { available: 4, used } },
      pendingPrompt: {
        player: "runner",
        kind: "choose-card",
        options: [{ id: CLEAVER, label: "Cleaver" }],
        min: 1,
        max: 1,
        source: MARJANAH,
        text: "Installing Marjanah (1 MU): trash installed programs until it fits",
      },
    } as unknown as PlayerView;
  }

  it("says the install trashes programs to make room, and how much", () => {
    const install = { type: "click-install", cardId: MARJANAH } as const;
    expect(describeAction(memoryView(4), install)).toBe("Install Marjanah, trashing programs to free 1 MU");
    expect(cardActionLabel(memoryView(4), install, 2)).toEqual({ title: "Install", detail: "2c · trash programs to free 1 MU" });
  });

  it("says nothing about memory for a program that fits, or a card that uses none", () => {
    expect(describeAction(memoryView(3), { type: "click-install", cardId: MARJANAH })).toBe("Install Marjanah");
    expect(cardActionLabel(memoryView(3), { type: "click-install", cardId: MARJANAH }, 0)).toEqual({ title: "Install", detail: "free" });
    expect(describeAction(memoryView(4), { type: "click-install", cardId: TELEWORK })).toBe("Install Telework Contract");
  });

  it("gives each program its memory on the buttons that choose one to trash", () => {
    expect(describeAction(memoryView(4), { type: "resolve-prompt", optionId: CLEAVER })).toBe("Cleaver (1 MU)");
  });
});
