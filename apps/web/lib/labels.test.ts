import type { InstanceId, PlayerView, ServerId } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import {
  accessedTrashCost,
  cardActionLabel,
  describeAction,
  describeEvent,
  installChoiceLabel,
  installMenuDetail,
  promptOptionLabels,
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
    [BRAN_HQ]: { id: BRAN_HQ, code: "30039", zone: { kind: "hq" } },
    [BRAN_RD_1]: { id: BRAN_RD_1, code: "30039", zone: { kind: "rd" } },
    [BRAN_RD_2]: { id: BRAN_RD_2, code: "30039", zone: { kind: "rd" } },
    [HEDGE_RD]: { id: HEDGE_RD, code: "30075", zone: { kind: "rd" } },
    [SMARTWARE]: { id: SMARTWARE, code: "30033", zone: { kind: "rig-resource" } },
    [GAMBLE_1]: { id: GAMBLE_1, code: "30030", zone: { kind: "grip" } },
    [GAMBLE_2]: { id: GAMBLE_2, code: "30030", zone: { kind: "grip" } },
    [NICO]: { id: NICO, code: "30037", zone: { kind: "server-root", serverId: "remote-0" } },
    [TITHE]: { id: TITHE, code: "30073", zone: { kind: "server-ice", serverId: "remote-0" } },
  };
  /** What a card on the table or in the hand is named: its title (`CardView`). */
  const tableNames = new Set(["Brân 1.0", "Hedge Fund", "Smartware Distributor", "Sure Gamble", "Nico Campaign", "Tithe"]);

  function promptView(viewer: "corp" | "runner", prompt: Record<string, unknown>): PlayerView {
    return { viewer, cards, corp: { servers: {} }, runner: { credits: 5 }, run: null, pendingPrompt: { player: viewer, min: 1, max: 1, source: null, ...prompt } } as unknown as PlayerView;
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
    const view = { ...promptView("runner", { kind: "access-trash-decision", options: ["trash", "skip", "trash-via-carnivore"], source: NICO }) } as PlayerView;
    const labels = promptOptionLabels(view, choose("trash", "skip", "trash-via-carnivore"));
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
