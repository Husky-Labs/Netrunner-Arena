import type { InstanceId, PlayerView, ServerId } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import {
  accessedTrashCost,
  aiPlaybackLabel,
  breakerStrength,
  cardActionLabel,
  describeAction,
  describeEvent,
  installChoiceLabel,
  installMenuDetail,
  installTrashes,
  runnerCreditsLabel,
} from "./labels";

const ACCESSED = "c-accessed" as InstanceId;

function accessView(code: string | null): PlayerView {
  return {
    cards: { [ACCESSED]: { id: ACCESSED, code } },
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
        [TROJAN]: { id: TROJAN, code: "30017" },
        [TITHE]: { id: TITHE, code: "30073" },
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
    expect(describeAction(hostView(), { type: "click-install", cardId: TROJAN, hostTarget: SOLO })).toBe(
      "Install Tranquilizer on unrezzed ice (Remote 1)"
    );
  });
});

describe("what an install trashes, for marking it on the table", () => {
  const OFFWORLD = "c-offworld" as InstanceId;
  const NICO = "c-nico" as InstanceId;
  const TITHE = "c-tithe" as InstanceId;
  const REMOTE = "remote-0" as ServerId;
  const view = {
    cards: {
      [OFFWORLD]: { id: OFFWORLD, code: "30067" },
      [NICO]: { id: NICO, code: "30037" },
      [TITHE]: { id: TITHE, code: "30073" },
    },
    corp: { servers: { [REMOTE]: { kind: "remote", remoteId: REMOTE, ice: [], root: [NICO] } } },
  } as unknown as PlayerView;

  it("names the asset an agenda replaces, and nothing for a new remote or for ice", () => {
    expect(installTrashes(view, { type: "click-install", cardId: OFFWORLD, destination: { serverId: REMOTE } })).toBe(NICO);
    expect(installTrashes(view, { type: "click-install", cardId: OFFWORLD, destination: { newRemote: true } })).toBeNull();
    expect(installTrashes(view, { type: "click-install", cardId: TITHE, destination: { serverId: REMOTE } })).toBeNull();
  });
});

describe("icebreaker strength on the table", () => {
  const ECHELON = "c-echelon" as InstanceId;
  const CLEAVER = "c-cleaver" as InstanceId;
  const LEECH = "c-leech" as InstanceId;

  function rigView(strengthBoosts: Record<string, number> | null): PlayerView {
    return {
      cards: {
        [ECHELON]: { id: ECHELON, code: "30025", zone: { kind: "rig-program" } },
        [CLEAVER]: { id: CLEAVER, code: "30006", zone: { kind: "rig-program" } },
        [LEECH]: { id: LEECH, code: "30008", zone: { kind: "rig-program" } },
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
    const view = { cards: { [TELEWORK]: { id: TELEWORK, code: "30027" } } } as unknown as PlayerView;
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
      [OFFWORLD]: { id: OFFWORLD, code: "30067" },
      [NICO]: { id: NICO, code: "30037" },
      [MANEGARM]: { id: MANEGARM, code: "30042" },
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
      [SPIN]: { id: SPIN, code: "30053" },
      [ICE]: { id: ICE, code: "30073" },
      [TROJAN]: { id: TROJAN, code: "30017" },
      [OFFWORLD]: { id: OFFWORLD, code: "30067" },
      [NICO]: { id: NICO, code: "30037" },
      [OUTER]: { id: OUTER, code: null },
      [INNER]: { id: INNER, code: null },
      [TELEWORK]: { id: TELEWORK, code: "30027" },
      [FERMENTER]: { id: FERMENTER, code: "30007" },
    },
    corp: {
      servers: {
        hq: { kind: "hq", remoteId: null, ice: [INNER, OUTER], root: [] },
        [REMOTE]: { kind: "remote", remoteId: REMOTE, ice: [], root: [NICO] },
      },
    },
  } as unknown as PlayerView;

  it("puts where an ice goes and its price in the detail, since the header already names the card", () => {
    expect(cardActionLabel(view, { type: "click-install", cardId: ICE, destination: { serverId: "hq" } }, 0)).toEqual({ title: "Install", detail: "on HQ · free" });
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
    expect(describeAction(accessView("30037"), { type: "resolve-prompt", optionId: "trash-via-carnivore" })).toBe(
      "Trash with Carnivore (2 cards from your grip)"
    );
  });
});

describe("action labels", () => {
  it("spells out the credit instead of a raw token", () => {
    expect(describeAction({} as PlayerView, { type: "click-credit" })).toBe("Gain 1 credit");
  });

  it("says whether Continue leads to more ice or to the server", () => {
    const inMovement = (approachIndex: number) => ({ run: { phase: "movement", approachIndex } }) as unknown as PlayerView;
    expect(describeAction(inMovement(1), { type: "continue-movement" })).toBe("Continue to the next ice");
    expect(describeAction(inMovement(0), { type: "continue-movement" })).toBe("Continue to the server");
  });

  it("prices a break with its discount applied", () => {
    const MARJANAH = "c-marjanah" as InstanceId;
    const afterRun = (made: boolean) =>
      ({ cards: { [MARJANAH]: { id: MARJANAH, code: "30016" } }, runner: { madeSuccessfulRunThisTurn: made } }) as unknown as PlayerView;
    const action = { type: "break-subroutines", breakerId: MARJANAH, abilityIndex: 0 } as const;
    expect(describeAction(afterRun(false), action)).toBe("Break 1 subroutine with Marjanah (2c)");
    expect(describeAction(afterRun(true), action)).toBe("Break 1 subroutine with Marjanah (1c)");
  });
});

describe("log lines", () => {
  const SPIN = "c-spin" as InstanceId;
  const logView = { cards: { [SPIN]: { id: SPIN, code: "30053" } } } as unknown as PlayerView;

  it("says who trashed a card", () => {
    expect(describeEvent(logView, { kind: "trashed", side: "corp", cardId: SPIN, by: "runner" })).toBe("Runner trashed Spin Doctor");
  });

  it("names R&D instead of its id", () => {
    expect(describeEvent(logView, { kind: "moved-to-rd", cardId: SPIN })).toBe("moved to R&D — Spin Doctor");
  });

  it("labels a card choice with where the card is", () => {
    const TITHE = "c-tithe" as InstanceId;
    const choosing = {
      cards: { [TITHE]: { id: TITHE, code: "30073", zone: { kind: "server-ice", serverId: "remote-0" } } },
      corp: { servers: {} },
      pendingPrompt: {
        player: "corp",
        kind: "choose-card",
        options: [
          { id: TITHE, label: "Tithe" },
          { id: "done", label: "Done" },
        ],
        min: 1,
        max: 1,
        source: null,
      },
    } as unknown as PlayerView;
    expect(describeAction(choosing, { type: "resolve-prompt", optionId: TITHE })).toBe("Tithe (Remote 1)");
    expect(describeAction(choosing, { type: "resolve-prompt", optionId: "done" })).toBe("Done");
  });
});
