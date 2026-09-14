import type { CardCode } from "@netrunner/data";
import type { GameState, InstanceId, PlayerView, ServerId } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import {
  accessedTrashCost,
  cardActionLabel,
  describeAction,
  describeEvent,
  emptyDrawWarning,
  installChoiceLabel,
  installMenuDetail,
  matchupLabel,
  mulliganPromptText,
  runnerCreditsLabel,
  seedNote,
  winReason,
  turnControlsHeading,
} from "./labels";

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

describe("unique card labels (CR §10.1.1)", () => {
  const OLD_COOKBOOK = "c-cookbook-old" as InstanceId;
  const NEW_COOKBOOK = "c-cookbook-new" as InstanceId;
  const LEECH = "c-leech" as InstanceId;
  const OLD_MANEGARM = "c-manegarm-old" as InstanceId;
  const NEW_MANEGARM = "c-manegarm-new" as InstanceId;

  const uniqueView = {
    cards: {
      [OLD_COOKBOOK]: { id: OLD_COOKBOOK, code: "30009", rezzed: false },
      [NEW_COOKBOOK]: { id: NEW_COOKBOOK, code: "30009", rezzed: false },
      [LEECH]: { id: LEECH, code: "30008", rezzed: false },
      [OLD_MANEGARM]: { id: OLD_MANEGARM, code: "30042", rezzed: true },
      [NEW_MANEGARM]: { id: NEW_MANEGARM, code: "30042", rezzed: false },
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
      "Cookbook trashed: only one copy of a unique card can be active"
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
      scoreArea: [],
    },
    runner: { rig: { programs: [], hardware: [], resources: [] } },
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

  it("logs whether each player took a mulligan", () => {
    expect(describeEvent(mulliganView, { kind: "hand-kept", side: "corp" })).toBe("The Corp kept their opening hand.");
    expect(describeEvent(mulliganView, { kind: "mulligan-taken", side: "runner" })).toBe("The Runner took a mulligan and drew a new opening hand.");
  });
});

describe("access order labels", () => {
  const VAULT = "c-vault" as InstanceId;
  const HIDDEN = "c-hidden-root" as InstanceId;
  const orderView = {
    cards: {
      [VAULT]: { id: VAULT, code: "30066", zone: { kind: "server-root", serverId: "hq" } },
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

describe("action labels", () => {
  it("spells out the credit instead of a raw token", () => {
    expect(describeAction({} as PlayerView, { type: "click-credit" })).toBe("Gain 1 credit");
  });

  it("offers End turn in the scoring window after the last click, and heads the buttons to say so", () => {
    expect(describeAction({} as PlayerView, { type: "pass" })).toBe("End turn");
    expect(turnControlsHeading([{ type: "pass" }])).toBe("Score an agenda or end your turn");
    expect(turnControlsHeading([{ type: "click-credit" }, { type: "click-draw" }])).toBe("Choose an action");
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

describe("game over", () => {
  const finished = (winner: GameState["winner"], corpPoints: number, runnerPoints: number) =>
    ({ winner, corp: { agendaPoints: corpPoints }, runner: { agendaPoints: runnerPoints } }) as unknown as GameState;
  const flatlined = [{ event: { kind: "flatlined", cause: "damage" } }];
  const identities = { corp: "30077" as CardCode, runner: "30076" as CardCode };

  it("gives the Runner's real total when a steal goes past 7", () => {
    expect(winReason(finished("runner", 3, 8), [])).toBe("The Runner stole 8 agenda points.");
    expect(winReason(finished("runner", 3, 7), [])).toBe("The Runner stole 7 agenda points.");
  });

  it("gives the Corp's real total when a score goes past 7", () => {
    expect(winReason(finished("corp", 9, 2), [])).toBe("The Corp scored 9 agenda points.");
  });

  it("calls a Corp win a flatline when the log has one or the Corp is short of 7", () => {
    const flatline = "The Runner was flatlined: more damage than cards in their grip.";
    expect(winReason(finished("corp", 4, 5), [])).toBe(flatline);
    expect(winReason(finished("corp", 7, 5), flatlined)).toBe(flatline);
  });

  it("calls a Runner win short of 7 the Corp decking out", () => {
    expect(winReason(finished("runner", 2, 6), [])).toBe("The Corp had to draw from an empty R&D.");
  });

  it("names both identities, Corp first", () => {
    expect(matchupLabel(identities)).toBe("The Syndicate: Profit over Principle vs. The Catalyst: Convention Breaker");
  });

  it("keeps the repro string in card codes", () => {
    expect(seedNote({ seed: 2002, humanSide: "corp", difficulty: "normal", identities })).toBe(
      "seed=2002 you=corp vs ai=normal corp=30077 runner=30076"
    );
  });
});

describe("installing a program over full memory", () => {
  const MARJANAH = "c-marjanah" as InstanceId;
  const CLEAVER = "c-cleaver" as InstanceId;
  const TELEWORK = "c-telework" as InstanceId;

  function memoryView(used: number): PlayerView {
    return {
      cards: {
        [MARJANAH]: { id: MARJANAH, code: "30016", zone: { kind: "grip" } },
        [CLEAVER]: { id: CLEAVER, code: "30006", zone: { kind: "rig-program" } },
        [TELEWORK]: { id: TELEWORK, code: "30027", zone: { kind: "grip" } },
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
