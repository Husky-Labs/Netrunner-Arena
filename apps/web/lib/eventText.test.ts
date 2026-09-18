import type { CardCode } from "@netrunner/data";
import type { GameEvent, GameState, InstanceId, PlayerView, ServerId } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { describeEvent, matchupLabel, seedNote, turnRecapText, TURN_RECAP_MAX_LINES, winReason } from "./eventText";
import { describeAction } from "./labels";
import type { LogEvent } from "./logEvent";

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

  const sentences: [string, LogEvent, string | null][] = [
    ["turn-begins", { kind: "turn-begins", side: "runner", turnNumber: 2 }, "Your turn begins."],
    ["clicked-credit", { kind: "clicked-credit", side: "corp" }, "The Corp spent a click to gain 1 credit."],
    ["clicked-draw", { kind: "clicked-draw", side: "runner" }, "You spent a click to draw a card."],
    ["runner-drew", { kind: "runner-drew", cardId: IN_GRIP }, "You drew Sure Gamble."],
    ["corp-drew", { kind: "corp-drew", cardId: HIDDEN_HQ }, "The Corp drew a card."],
    ["corp-decked-out", { kind: "corp-decked-out" }, "The Corp had to draw from an empty R&D."],
    ["discard-required", { kind: "discard-required", side: "runner", excess: 2 }, "You must discard 2 cards down to maximum hand size."],
    ["discarded (Runner)", { kind: "discarded", side: "runner", cardId: SURE_GAMBLE }, "You discarded Sure Gamble."],
    ["discarded (Corp)", { kind: "discarded", side: "corp", cardId: HIDDEN_HQ }, "The Corp discarded a card."],
    ["played", { kind: "played", side: "runner", cardId: SURE_GAMBLE }, "You played Sure Gamble."],
    ["installed (ice)", { kind: "installed", side: "corp", cardId: PING, serverId: "remote-0" }, "The Corp installed Ping protecting Remote 1."],
    ["installed (unrezzed ice)", { kind: "installed", side: "corp", cardId: HIDDEN_ICE, serverId: "hq" }, "The Corp installed a piece of ice protecting HQ."],
    ["installed (facedown)", { kind: "installed", side: "corp", cardId: HIDDEN_ROOT, serverId: "remote-0" }, "The Corp installed a card in Remote 1."],
    ["installed (Trojan)", { kind: "installed", side: "runner", cardId: TRANQUILIZER }, "You installed Tranquilizer on Ping."],
    ["rezzed", { kind: "rezzed", cardId: PING }, "The Corp rezzed Ping."],
    ["derezzed", { kind: "derezzed", cardId: HIDDEN_ICE, code: "30055" as CardCode, sourceId: TRANQUILIZER }, "Tranquilizer derezzed Ping."],
    ["advanced", { kind: "advanced", cardId: HIDDEN_ROOT, previousAdvancementCount: 0 }, "The Corp advanced a card in Remote 1."],
    ["scored", { kind: "scored", cardId: OFFWORLD, agendaPoints: 2, serverId: "remote-0" }, "The Corp scored Offworld Office (2 agenda points)."],
    ["scoring-locked", { kind: "scoring-locked" }, "The Corp can't score agendas for the rest of this turn."],
    ["purged", { kind: "purged" }, "The Corp purged virus counters."],
    ["ice-swapped", { kind: "ice-swapped", cardIds: [TITHE, HIDDEN_ICE] }, "Tithe and a piece of ice swapped places."],
    ["used-ability", { kind: "used-ability", cardId: TELEWORK, abilityIndex: 0 }, 'You used Telework Contract: "Take 3 credits from here".'],
    [
      "chose",
      { kind: "chose", side: "corp", label: "Trash 1 installed Runner card.", cardId: ANSEL },
      'The Corp chose "Trash 1 installed Runner card" (Ansel 1.0).',
    ],
    ["chose Done", { kind: "chose", side: "corp", label: "Done", cardId: HIDDEN_ROOT }, null],
    ["run-initiated", { kind: "run-initiated", serverId: "hq" }, "You started a run on HQ."],
    ["encountered", { kind: "encountered", iceId: PING }, "You encountered Ping."],
    ["declined-rez", { kind: "declined-rez", iceId: HIDDEN_ICE }, "The Corp didn't rez the ice."],
    ["subroutine-resolved", { kind: "subroutine-resolved", iceId: PING, index: 0 }, 'Ping fired "End the run".'],
    ["subroutines-broken", { kind: "subroutines-broken", iceId: TITHE, breakerId: CARMEN, indices: [0] }, 'Carmen broke "Do 1 net damage" on Tithe.'],
    ["strength-pumped (ice)", { kind: "strength-pumped", targetId: FUNHOUSE, breakerId: LEECH, amount: -1 }, "Leech gave Funhouse −1 strength."],
    ["strength-pumped (breaker)", { kind: "strength-pumped", targetId: CARMEN, breakerId: CARMEN, amount: 2 }, "Carmen got +2 strength."],
    ["passed-ice", { kind: "passed-ice", iceId: HIDDEN_ICE }, "You passed a piece of ice."],
    ["approached-server", { kind: "approached-server", serverId: "remote-0" }, "You approached Remote 1."],
    ["jacked-out", { kind: "jacked-out" }, "You jacked out."],
    ["archives-revealed", { kind: "archives-revealed" }, "The facedown cards in Archives were turned faceup."],
    ["accessed", { kind: "accessed", cardId: HIDDEN_HQ, code: "30075" as CardCode, serverId: "hq" }, "You accessed Hedge Fund in HQ."],
    ["stolen", { kind: "stolen", cardId: OFFWORLD, agendaPoints: 2 }, "You stole Offworld Office (2 agenda points)."],
    ["steal-prevented", { kind: "steal-prevented", cardId: HIDDEN_ROOT, code: "30067" as CardCode }, "You couldn't steal Offworld Office."],
    ["trashed", { kind: "trashed", side: "corp", cardId: NICO, by: "runner", whileAccessing: true }, "You trashed Nico Campaign."],
    [
      "run-complete (successful)",
      { kind: "run-complete", successful: true, serverId: "rd", accessCount: 2, stoleAgenda: true, persistentTriggers: [] },
      "The run on R&D was successful: you accessed 2 cards and stole an agenda.",
    ],
    [
      "run-complete (unsuccessful)",
      { kind: "run-complete", successful: false, serverId: "remote-0", accessCount: 0, stoleAgenda: false, persistentTriggers: [] },
      "The run on Remote 1 was unsuccessful.",
    ],
    [
      "damage",
      { kind: "damage", damageType: "net", amount: 2, sourceId: ANSEL, sourceCode: "30038" as CardCode, cardIds: [SURE_GAMBLE, CLEAVER] },
      "Ansel 1.0 did 2 net damage; you trashed Sure Gamble and Cleaver.",
    ],
    ["damage (empty grip)", { kind: "damage", damageType: "meat", amount: 1, cardIds: [] }, "You took 1 meat damage, with no cards in the grip to trash."],
    ["flatlined", { kind: "flatlined", cause: "damage" }, "You flatlined."],
    ["gained-credits", { kind: "gained-credits", side: "corp", amount: 9 }, "The Corp gained 9 credits."],
    ["lost-credits", { kind: "lost-credits", side: "runner", amount: 1 }, "You lost 1 credit."],
    ["lost-credits (none)", { kind: "lost-credits", side: "runner", amount: 0 }, null],
    ["paid-credits", { kind: "paid-credits", side: "runner", amount: 2 }, "You paid 2 credits."],
    ["credits-loaded", { kind: "credits-loaded", cardId: RED_TEAM, amount: 12 }, "12 credits were placed on Red Team."],
    ["credits-taken", { kind: "credits-taken", cardId: RED_TEAM, side: "runner", amount: 3 }, "You took 3 credits from Red Team."],
    ["gained-clicks", { kind: "gained-clicks", side: "runner", amount: 1 }, "You gained 1 click."],
    ["lost-clicks", { kind: "lost-clicks", side: "corp", amount: 2 }, "The Corp lost 2 clicks."],
    ["tagged", { kind: "tagged", amount: 1 }, "You took 1 tag."],
    ["tag-removed", { kind: "tag-removed" }, "You removed 1 tag."],
    ["virus-counter-added", { kind: "virus-counter-added", cardId: LEECH, amount: 1 }, "1 virus counter was placed on Leech."],
    ["max-hand-size-modified", { kind: "max-hand-size-modified", side: "runner", amount: -1, sourceId: undefined }, "Your maximum hand size went down by 1."],
    ["max-mu-modified", { kind: "max-mu-modified", amount: 1, sourceId: PANTOGRAPH }, "Your memory went up by 1 (Pantograph)."],
    ["moved-to-hq", { kind: "moved-to-hq", cardId: HIDDEN_HQ }, "A card was moved to HQ."],
    ["moved-to-rd", { kind: "moved-to-rd", cardId: HIDDEN_HQ }, "A card was moved to R&D."],
    ["rd-shuffled", { kind: "rd-shuffled" }, "R&D was shuffled."],
    ["revealed", { kind: "revealed", cardId: HIDDEN_HQ, code: "30075" as CardCode }, "Hedge Fund was revealed."],
    ["added-to-grip", { kind: "added-to-grip", cardId: IN_GRIP }, "You added Sure Gamble to your grip."],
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
    expect(describeEvent(corpView, { kind: "corp-drew", cardId: PING })).toBe("You drew Ping.");
    expect(describeEvent(runnerView, { kind: "moved-to-hq", cardId: PING })).toBe("A card was moved to HQ.");
    expect(describeEvent(corpView, { kind: "moved-to-hq", cardId: PING })).toBe("Ping was moved to HQ.");
    expect(describeEvent(corpView, { kind: "runner-drew", cardId: IN_GRIP })).toBe("The Runner drew a card.");
    // Your own side is "You"; the other side keeps its name.
    expect(describeEvent(corpView, { kind: "encountered", iceId: PING })).toBe("The Runner encountered Ping.");
    expect(describeEvent(corpView, { kind: "rezzed", cardId: PING })).toBe("You rezzed Ping.");
  });

  it("names an unrezzed card only from a code the event carries", () => {
    expect(describeEvent(runnerView, { kind: "derezzed", cardId: HIDDEN_ICE, sourceId: TRANQUILIZER })).toBe("Tranquilizer derezzed a piece of ice.");
    expect(describeEvent(runnerView, { kind: "rezzed", cardId: HIDDEN_ROOT })).toBe("The Corp rezzed a card.");
  });

  it("labels a card choice with where the card is", () => {
    const TITHE = "c-tithe" as InstanceId;
    const choosing = {
      cards: { [TITHE]: { id: TITHE, code: "30073" as CardCode, zone: { kind: "server-ice", serverId: "remote-0" } } },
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
  const flatlined: { event: LogEvent }[] = [{ event: { kind: "flatlined", cause: "damage" } }];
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
    expect(seedNote({ seed: 2002, humanSide: "corp", difficulty: "normal", identities })).toBe("seed=2002 you=corp vs ai=normal corp=30077 runner=30076");
  });
});

describe("turn recap", () => {
  const PING = "c-ping" as InstanceId;
  const ROOT = "c-root" as InstanceId;
  const CLEAVER = "c-cleaver" as InstanceId;
  const card = (id: InstanceId, code: string | null, zone: object) => ({ id, code, zone, hostedOn: null });
  const runnerView = {
    viewer: "runner",
    corp: { credits: 7 },
    runner: { credits: 3 },
    cards: Object.fromEntries(
      [
        card(PING, "30055", { kind: "server-ice", serverId: "hq" }),
        card(ROOT, null, { kind: "server-root", serverId: "remote-0" }),
        card(CLEAVER, "30006", { kind: "heap" }),
      ].map((c) => [c.id, c])
    ),
  } as unknown as PlayerView;

  it("lists the Corp's moves, counts a repeat, and totals its credits and draws", () => {
    const events: GameEvent[] = [
      { kind: "corp-drew", cardId: "c-drawn" as InstanceId },
      { kind: "clicked-credit", side: "corp" },
      { kind: "installed", side: "corp", cardId: ROOT, serverId: "remote-0" },
      { kind: "advanced", cardId: ROOT, previousAdvancementCount: 0 },
      { kind: "lost-credits", side: "corp", amount: 1 },
      { kind: "advanced", cardId: ROOT, previousAdvancementCount: 1 },
      { kind: "lost-credits", side: "corp", amount: 1 },
      { kind: "rezzed", cardId: PING },
      { kind: "gained-credits", side: "corp", amount: 3 },
      { kind: "corp-drew", cardId: "c-drawn-2" as InstanceId },
    ];
    const recap = turnRecapText(runnerView, "corp", events, 5);
    expect(recap.lines).toEqual([
      "The Corp installed a card in Remote 1.",
      "The Corp advanced a card in Remote 1 (×2).",
      "The Corp rezzed Ping.",
      "The Corp went from 5 credits to 7.",
      "The Corp drew 2 cards.",
    ]);
    expect(recap.more).toBe(0);
    expect(recap.cardIds).toEqual([ROOT, PING]);
  });

  it("leaves out what the other side did in the turn, and a run's inner steps", () => {
    const corpView = { ...runnerView, viewer: "corp" } as PlayerView;
    const events: GameEvent[] = [
      { kind: "run-initiated", serverId: "hq" },
      { kind: "encountered", iceId: PING },
      { kind: "trashed", side: "runner", cardId: CLEAVER, by: "corp" },
      { kind: "run-complete", successful: false, serverId: "hq", accessCount: 0, stoleAgenda: false, persistentTriggers: [] },
      { kind: "clicked-credit", side: "corp" },
    ];
    expect(turnRecapText(corpView, "runner", events, 3).lines).toEqual(["The run on HQ was unsuccessful."]);
  });

  it("keeps the totals when there are more moves than fit, and counts the rest", () => {
    const events: GameEvent[] = [
      ...Array.from({ length: 8 }, (_, i): GameEvent => ({
        kind: "run-complete",
        successful: false,
        serverId: `remote-${i}` as ServerId,
        accessCount: 0,
        stoleAgenda: false,
        persistentTriggers: [],
      })),
      { kind: "clicked-credit", side: "runner" },
    ];
    const recap = turnRecapText(runnerView, "runner", events, 0);
    expect(recap.lines).toHaveLength(TURN_RECAP_MAX_LINES);
    expect(recap.lines.at(-1)).toBe("You went from 0 credits to 3.");
    expect(recap.more).toBe(8 - (TURN_RECAP_MAX_LINES - 1));
  });
});
