import type { GameEvent, InstanceId, PlayerView, ServerId } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import {
  accessedTrashCost,
  cardActionLabel,
  describeAction,
  describeEvent,
  installChoiceLabel,
  installMenuDetail,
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
  const PING = "c-ping" as InstanceId;
  const TITHE = "c-tithe" as InstanceId;
  const FUNHOUSE = "c-funhouse" as InstanceId;
  const ANSEL = "c-ansel" as InstanceId;
  const HIDDEN_ICE = "c-hidden-ice" as InstanceId;
  const HIDDEN_ROOT = "c-hidden-root" as InstanceId;
  const HIDDEN_HQ = "c-hidden-hq" as InstanceId;
  const NICO = "c-nico" as InstanceId;
  const OFFWORLD = "c-offworld" as InstanceId;
  const CARMEN = "c-carmen" as InstanceId;
  const LEECH = "c-leech" as InstanceId;
  const TRANQUILIZER = "c-tranquilizer" as InstanceId;
  const RED_TEAM = "c-red-team" as InstanceId;
  const TELEWORK = "c-telework" as InstanceId;
  const PANTOGRAPH = "c-pantograph" as InstanceId;
  const SURE_GAMBLE = "c-sure-gamble" as InstanceId;
  const CLEAVER = "c-cleaver" as InstanceId;
  const IN_GRIP = "c-in-grip" as InstanceId;

  const card = (cardId: InstanceId, code: string | null, zone: object, extra: object = {}) => ({ id: cardId, code, zone, hostedOn: null, ...extra });
  const iceIn = (serverId: string) => ({ kind: "server-ice", serverId });

  /** What the Runner sees: the Corp's unrezzed and HQ cards have no code. */
  const runnerView = {
    viewer: "runner",
    cards: Object.fromEntries(
      [
        card(PING, "30055", iceIn("remote-0")),
        card(TITHE, "30073", iceIn("hq")),
        card(FUNHOUSE, "30054", iceIn("rd")),
        card(ANSEL, "30038", iceIn("hq")),
        card(HIDDEN_ICE, null, iceIn("hq")),
        card(HIDDEN_ROOT, null, { kind: "server-root", serverId: "remote-0" }),
        card(HIDDEN_HQ, null, { kind: "hq" }),
        card(NICO, "30037", { kind: "archives", faceup: true }),
        card(OFFWORLD, "30067", { kind: "runner-score" }),
        card(CARMEN, "30015", { kind: "rig-program" }),
        card(LEECH, "30008", { kind: "rig-program" }),
        card(TRANQUILIZER, "30017", { kind: "rig-program" }, { hostedOn: PING }),
        card(RED_TEAM, "30018", { kind: "rig-resource" }),
        card(TELEWORK, "30027", { kind: "rig-resource" }),
        card(PANTOGRAPH, "30023", { kind: "rig-hardware" }),
        card(SURE_GAMBLE, "30030", { kind: "heap" }),
        card(CLEAVER, "30006", { kind: "heap" }),
        card(IN_GRIP, "30030", { kind: "grip" }),
      ].map((c) => [c.id, c])
    ),
  } as unknown as PlayerView;

  const sentences: [string, GameEvent, string | null][] = [
    ["turn-begins", { kind: "turn-begins", side: "runner", turnNumber: 2 }, "The Runner's turn begins."],
    ["clicked-credit", { kind: "clicked-credit", side: "corp" }, "The Corp spent a click to gain 1 credit."],
    ["clicked-draw", { kind: "clicked-draw", side: "runner" }, "The Runner spent a click to draw a card."],
    ["runner-drew", { kind: "runner-drew", cardId: IN_GRIP }, "The Runner drew Sure Gamble."],
    ["corp-drew", { kind: "corp-drew", cardId: HIDDEN_HQ }, "The Corp drew a card."],
    ["corp-decked-out", { kind: "corp-decked-out" }, "The Corp had to draw from an empty R&D."],
    ["discard-required", { kind: "discard-required", side: "runner", excess: 2 }, "The Runner must discard 2 cards down to maximum hand size."],
    ["discarded (Runner)", { kind: "discarded", side: "runner", cardId: SURE_GAMBLE }, "The Runner discarded Sure Gamble."],
    ["discarded (Corp)", { kind: "discarded", side: "corp", cardId: HIDDEN_HQ }, "The Corp discarded a card."],
    ["played", { kind: "played", side: "runner", cardId: SURE_GAMBLE }, "The Runner played Sure Gamble."],
    ["installed (ice)", { kind: "installed", side: "corp", cardId: PING, serverId: "remote-0" }, "The Corp installed Ping protecting Remote 1."],
    ["installed (unrezzed ice)", { kind: "installed", side: "corp", cardId: HIDDEN_ICE, serverId: "hq" }, "The Corp installed a piece of ice protecting HQ."],
    ["installed (facedown)", { kind: "installed", side: "corp", cardId: HIDDEN_ROOT, serverId: "remote-0" }, "The Corp installed a card in Remote 1."],
    ["installed (Trojan)", { kind: "installed", side: "runner", cardId: TRANQUILIZER }, "The Runner installed Tranquilizer on Ping."],
    ["rezzed", { kind: "rezzed", cardId: PING }, "The Corp rezzed Ping."],
    ["derezzed", { kind: "derezzed", cardId: HIDDEN_ICE, code: "30055", sourceId: TRANQUILIZER }, "Tranquilizer derezzed Ping."],
    ["advanced", { kind: "advanced", cardId: HIDDEN_ROOT, previousAdvancementCount: 0 }, "The Corp advanced a card in Remote 1."],
    ["scored", { kind: "scored", cardId: OFFWORLD, agendaPoints: 2, serverId: "remote-0" }, "The Corp scored Offworld Office (2 agenda points)."],
    ["scoring-locked", { kind: "scoring-locked" }, "The Corp can't score agendas for the rest of this turn."],
    ["purged", { kind: "purged" }, "The Corp purged virus counters."],
    ["ice-swapped", { kind: "ice-swapped", cardIds: [TITHE, HIDDEN_ICE] }, "Tithe and a piece of ice swapped places."],
    ["used-ability", { kind: "used-ability", cardId: TELEWORK, abilityIndex: 0 }, 'The Runner used Telework Contract: "Take 3 credits from here".'],
    ["chose", { kind: "chose", side: "corp", label: "Trash 1 installed Runner card.", cardId: ANSEL }, 'The Corp chose "Trash 1 installed Runner card" (Ansel 1.0).'],
    ["chose Done", { kind: "chose", side: "corp", label: "Done", cardId: HIDDEN_ROOT }, null],
    ["run-initiated", { kind: "run-initiated", serverId: "hq" }, "The Runner started a run on HQ."],
    ["approached", { kind: "approached", iceId: PING }, "The Runner encountered Ping."],
    ["declined-rez", { kind: "declined-rez", iceId: HIDDEN_ICE }, "The Corp didn't rez the ice."],
    ["subroutine-resolved", { kind: "subroutine-resolved", iceId: PING, index: 0 }, 'Ping fired "End the run".'],
    ["subroutines-broken", { kind: "subroutines-broken", iceId: TITHE, breakerId: CARMEN, indices: [0] }, 'Carmen broke "Do 1 net damage" on Tithe.'],
    ["strength-pumped (ice)", { kind: "strength-pumped", targetId: FUNHOUSE, breakerId: LEECH, amount: -1 }, "Leech gave Funhouse −1 strength."],
    ["strength-pumped (breaker)", { kind: "strength-pumped", targetId: CARMEN, breakerId: CARMEN, amount: 2 }, "Carmen got +2 strength."],
    ["passed-ice", { kind: "passed-ice", iceId: HIDDEN_ICE }, "The Runner passed a piece of ice."],
    ["approached-server", { kind: "approached-server", serverId: "remote-0" }, "The Runner approached Remote 1."],
    ["jacked-out", { kind: "jacked-out" }, "The Runner jacked out."],
    ["archives-revealed", { kind: "archives-revealed" }, "The facedown cards in Archives were turned faceup."],
    ["accessed", { kind: "accessed", cardId: HIDDEN_HQ, code: "30075", serverId: "hq" }, "The Runner accessed Hedge Fund in HQ."],
    ["stolen", { kind: "stolen", cardId: OFFWORLD, agendaPoints: 2 }, "The Runner stole Offworld Office (2 agenda points)."],
    ["steal-prevented", { kind: "steal-prevented", cardId: HIDDEN_ROOT, code: "30067" }, "The Runner couldn't steal Offworld Office."],
    ["trashed", { kind: "trashed", side: "corp", cardId: NICO, by: "runner", whileAccessing: true }, "The Runner trashed Nico Campaign."],
    [
      "run-complete (successful)",
      { kind: "run-complete", successful: true, serverId: "rd", accessCount: 2, stoleAgenda: true },
      "The run on R&D was successful: the Runner accessed 2 cards and stole an agenda.",
    ],
    ["run-complete (unsuccessful)", { kind: "run-complete", successful: false, serverId: "remote-0", accessCount: 0 }, "The run on Remote 1 was unsuccessful."],
    [
      "damage",
      { kind: "damage", damageType: "net", amount: 2, sourceId: ANSEL, sourceCode: "30038", cardIds: [SURE_GAMBLE, CLEAVER] },
      "Ansel 1.0 did 2 net damage; the Runner trashed Sure Gamble and Cleaver.",
    ],
    ["damage (empty grip)", { kind: "damage", damageType: "meat", amount: 1, cardIds: [] }, "The Runner took 1 meat damage, with no cards in the grip to trash."],
    ["flatlined", { kind: "flatlined", cause: "damage" }, "The Runner flatlined."],
    ["gained-credits", { kind: "gained-credits", side: "corp", amount: 9 }, "The Corp gained 9 credits."],
    ["lost-credits", { kind: "lost-credits", side: "runner", amount: 1 }, "The Runner lost 1 credit."],
    ["lost-credits (none)", { kind: "lost-credits", side: "runner", amount: 0 }, null],
    ["paid-credits", { kind: "paid-credits", side: "runner", amount: 2 }, "The Runner paid 2 credits."],
    ["credits-loaded", { kind: "credits-loaded", cardId: RED_TEAM, amount: 12 }, "12 credits were placed on Red Team."],
    ["credits-taken", { kind: "credits-taken", cardId: RED_TEAM, side: "runner", amount: 3 }, "The Runner took 3 credits from Red Team."],
    ["gained-clicks", { kind: "gained-clicks", side: "runner", amount: 1 }, "The Runner gained 1 click."],
    ["lost-clicks", { kind: "lost-clicks", side: "corp", amount: 2 }, "The Corp lost 2 clicks."],
    ["tagged", { kind: "tagged", amount: 1 }, "The Runner took 1 tag."],
    ["tag-removed", { kind: "tag-removed" }, "The Runner removed 1 tag."],
    ["virus-counter-added", { kind: "virus-counter-added", cardId: LEECH, amount: 1 }, "1 virus counter was placed on Leech."],
    ["max-hand-size-modified", { kind: "max-hand-size-modified", side: "runner", amount: -1 }, "The Runner's maximum hand size went down by 1."],
    ["max-mu-modified", { kind: "max-mu-modified", amount: 1, sourceId: PANTOGRAPH }, "The Runner's memory went up by 1 (Pantograph)."],
    ["moved-to-hq", { kind: "moved-to-hq", cardId: HIDDEN_HQ }, "A card was moved to HQ."],
    ["moved-to-rd", { kind: "moved-to-rd", cardId: HIDDEN_HQ }, "A card was moved to R&D."],
    ["rd-shuffled", { kind: "rd-shuffled" }, "R&D was shuffled."],
    ["revealed", { kind: "revealed", cardId: HIDDEN_HQ, code: "30075" }, "Hedge Fund was revealed."],
    ["added-to-grip", { kind: "added-to-grip", cardId: IN_GRIP }, "The Runner added Sure Gamble to the grip."],
    ["breach-begins", { kind: "breach-begins", serverId: "hq" }, null],
    ["breach-complete", { kind: "breach-complete", serverId: "hq" }, null],
    ["run-ends", { kind: "run-ends", successful: false }, null],
    ["corp-discard-ends", { kind: "corp-discard-ends" }, null],
    ["damage-trashed", { kind: "damage-trashed", cardId: SURE_GAMBLE }, null],
  ];

  it.each(sentences)("%s", (_, event, expected) => {
    expect(describeEvent(runnerView, event)).toBe(expected);
  });

  it("doesn't name a card drawn into or moved to a hidden zone for the opponent, even once it's visible again", () => {
    const corpView = { ...runnerView, viewer: "corp" } as PlayerView;
    expect(describeEvent(runnerView, { kind: "corp-drew", cardId: PING })).toBe("The Corp drew a card.");
    expect(describeEvent(corpView, { kind: "corp-drew", cardId: PING })).toBe("The Corp drew Ping.");
    expect(describeEvent(runnerView, { kind: "moved-to-hq", cardId: PING })).toBe("A card was moved to HQ.");
    expect(describeEvent(corpView, { kind: "moved-to-hq", cardId: PING })).toBe("Ping was moved to HQ.");
    expect(describeEvent(corpView, { kind: "runner-drew", cardId: IN_GRIP })).toBe("The Runner drew a card.");
  });

  it("names an unrezzed card only from a code the event carries", () => {
    expect(describeEvent(runnerView, { kind: "derezzed", cardId: HIDDEN_ICE, sourceId: TRANQUILIZER })).toBe("Tranquilizer derezzed a piece of ice.");
    expect(describeEvent(runnerView, { kind: "rezzed", cardId: HIDDEN_ROOT })).toBe("The Corp rezzed a card.");
  });

  it("still gives a kind with no sentence of its own a line", () => {
    expect(describeEvent(runnerView, { kind: "some-new-thing", cardId: PING })).toBe("Some new thing: Ping.");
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
