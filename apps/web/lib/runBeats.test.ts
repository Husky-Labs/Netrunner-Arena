import { getCard, type CardCode } from "@netrunner/data";
import { asideCardLayout, runBeatPlacement } from "./runBeats";
import type { Action, GameEvent, InstanceId, PlayerView, ServerId } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import {
  accessDamageText,
  accessedCardFace,
  accessOutcomeText,
  holdRunBeatTimer,
  releaseRunBeatTimer,
  RUN_BEAT_MAX_HOLD_MS,
  runBeatDurationMs,
  runBeatsFromEvents,
  runBeatTimerDueInMs,
  damageOnAccess,
  runResultText,
  scoresInFlight,
  startRunBeatTimer,
  type AccessedCard,
  type RunBeat,
} from "./runBeats";

const A = "c-a" as InstanceId;
const B = "c-b" as InstanceId;
const ICE = "c-ice" as InstanceId;
const RD = "rd" as ServerId;

function viewWith(partial: Partial<PlayerView> = {}, points = { corp: 0, runner: 0 }): PlayerView {
  return {
    cards: {},
    pendingPrompt: null,
    corp: { agendaPoints: points.corp },
    runner: { agendaPoints: points.runner },
    ...partial,
  } as unknown as PlayerView;
}

const runOnRd: GameEvent[] = [
  { kind: "run-initiated", serverId: "rd" },
  { kind: "approached-server", serverId: "rd" },
  { kind: "breach-begins", serverId: "rd" },
];

function complete(extra: Partial<Extract<GameEvent, { kind: "run-complete" }>> = {}): GameEvent {
  return { kind: "run-complete", successful: true, serverId: "rd", stoleAgenda: false, accessCount: 1, persistentTriggers: [], ...extra };
}

const runAction = { type: "run", serverId: RD } as Action;

describe("accessedCardFace", () => {
  const accessed = (code: string | null): AccessedCard => ({ cardId: A, code: code as CardCode | null, outcome: { kind: "left" } });

  // #111: the view lists a card back in R&D or HQ by its slot (`rd-0`), never by the id the accessed event carries.
  it("draws a card the view lists only by its slot from the beat, in the pile it was accessed from", () => {
    const view = viewWith({ cards: { ["rd-0" as InstanceId]: { id: "rd-0", code: null, zone: { kind: "rd" } } } as unknown as PlayerView["cards"] });
    expect(accessedCardFace(view, accessed("30075"), RD)).toMatchObject({
      id: A,
      code: "30075",
      zone: { kind: "rd" },
      facedown: false,
      rezzed: false,
      hosted: [],
    });
    expect(accessedCardFace(viewWith(), accessed("30075"), "hq" as ServerId)).toMatchObject({ code: "30075", zone: { kind: "hq" } });
    expect(accessedCardFace(viewWith(), accessed("30075"), "remote-1" as ServerId)).toMatchObject({ zone: { kind: "server-root", serverId: "remote-1" } });
  });

  it("uses the view's card when it has one, with the code the access revealed", () => {
    const counters = { advancement: 2 };
    const view = viewWith({
      cards: { [A]: { id: A, code: null, zone: { kind: "server-root", serverId: "remote-1" }, counters } } as unknown as PlayerView["cards"],
    });
    expect(accessedCardFace(view, accessed("30001"), "remote-1" as ServerId)).toMatchObject({ id: A, code: "30001", counters });
  });
});

describe("runBeatsFromEvents", () => {
  it("shows an accessed card nothing happened to, then a successful result", () => {
    const beats = runBeatsFromEvents({
      events: [...runOnRd, { kind: "accessed", cardId: A, code: "30075" as CardCode }, { kind: "breach-complete", serverId: "rd" }, complete()],
      action: runAction,
      viewAfter: viewWith(),
      humanSide: "runner",
      attackedServer: null,
      promptSource: null,
    });
    expect(beats).toEqual([
      { kind: "access", serverId: "rd", byHuman: true, cards: [{ cardId: A, code: "30075", outcome: { kind: "left" } }] },
      { kind: "result", serverId: "rd", byHuman: true, outcome: "successful", accessCount: 1, stoleAgenda: false, endedBy: null },
    ]);
  });

  it("marks a stolen agenda with its points, which land in the Runner's score area before the result", () => {
    const beats = runBeatsFromEvents({
      events: [
        ...runOnRd,
        { kind: "accessed", cardId: A, code: "30001" as CardCode },
        { kind: "stolen", cardId: A, agendaPoints: 2 },
        complete({ stoleAgenda: true }),
      ],
      action: runAction,
      viewAfter: viewWith({}, { corp: 1, runner: 5 }),
      humanSide: "corp",
      attackedServer: null,
      promptSource: null,
    });
    expect(beats[0]).toMatchObject({ byHuman: false, cards: [{ cardId: A, outcome: { kind: "stolen", agendaPoints: 2 } }] });
    expect(beats[1]).toEqual({ kind: "score", side: "runner", byHuman: false, cardId: A, code: "30001", points: 2, total: 5 });
    expect(beats[2]).toMatchObject({ kind: "result", byHuman: false, stoleAgenda: true });
  });

  it("lands an agenda the Corp scores, with each score's running total", () => {
    const view = viewWith({ cards: { [A]: { code: "30001" }, [B]: { code: "30002" } } as unknown as PlayerView["cards"] }, { corp: 6, runner: 0 });
    const beats = runBeatsFromEvents({
      events: [
        { kind: "scored", cardId: A, agendaPoints: 2, serverId: "remote-1" },
        { kind: "scored", cardId: B, agendaPoints: 3, serverId: "remote-2" },
      ],
      action: null,
      viewAfter: view,
      humanSide: "corp",
      attackedServer: null,
      promptSource: null,
    });
    expect(beats).toEqual([
      { kind: "score", side: "corp", byHuman: true, cardId: A, code: "30001", points: 2, total: 3 },
      { kind: "score", side: "corp", byHuman: true, cardId: B, code: "30002", points: 3, total: 6 },
    ]);
  });

  // #113: accessing a card in R&D or HQ, the Runner's own view names the
  // prompt's card by its slot (`rd-0`), so only the state's own source id
  // matches the beat and keeps the card out of the result while AccessPanel
  // is asking about it.
  it("leaves out the card the human is deciding whether to trash, matched by the state's id and not the view's slot", () => {
    const beats = runBeatsFromEvents({
      events: [...runOnRd, { kind: "accessed", cardId: A, code: "30075" as CardCode }, { kind: "accessed", cardId: B, code: "30055" as CardCode }],
      action: runAction,
      viewAfter: viewWith({
        pendingPrompt: { player: "runner", kind: "access-trash-decision", options: [], min: 1, max: 1, source: "rd-0" as InstanceId },
      }),
      humanSide: "runner",
      attackedServer: null,
      promptSource: B,
    });
    expect(beats).toEqual([{ kind: "access", serverId: "rd", byHuman: true, cards: [{ cardId: A, code: "30075", outcome: { kind: "left" } }] }]);
  });

  describe("damage an accessed card did", () => {
    const G1 = "c-g1" as InstanceId;
    const G2 = "c-g2" as InstanceId;
    const heap = viewWith({
      cards: { [G1]: { id: G1, code: "30075" }, [G2]: { id: G2, code: "30055" } } as unknown as PlayerView["cards"],
    });
    const urticaAccess: GameEvent[] = [
      { kind: "run-initiated", serverId: "remote-1" },
      { kind: "breach-begins", serverId: "remote-1" },
      { kind: "accessed", cardId: A, code: "30045" as CardCode, serverId: "remote-1" },
      { kind: "damage-trashed", cardId: G1 },
      { kind: "damage-trashed", cardId: G2 },
      { kind: "damage", damageType: "net", amount: 3, cardIds: [G1, G2], sourceId: A, sourceCode: "30045" as CardCode },
    ];
    const titles = [getCard("30075" as CardCode).title, getCard("30055" as CardCode).title];

    it("goes with the card, naming the grip cards it trashed, and says when it flatlined", () => {
      const beats = runBeatsFromEvents({
        events: [...urticaAccess, { kind: "flatlined", cause: "damage" }],
        action: runAction,
        viewAfter: heap,
        humanSide: "runner",
        attackedServer: null,
        promptSource: null,
      });
      expect(beats[0]).toMatchObject({
        kind: "access",
        cards: [{ cardId: A, damage: { amount: 3, damageType: "net", trashed: titles, flatlined: true } }],
      });
      const [card] = (beats[0] as Extract<RunBeat, { kind: "access" }>).cards;
      expect(accessDamageText(card!.damage!)).toBe(`3 net damage · ${titles[0]} and ${titles[1]} trashed · flatlined`);
    });

    it("is found for the trash decision on that card, and not once a later access has begun", () => {
      expect(damageOnAccess(urticaAccess, A, heap)).toMatchObject({ amount: 3, trashed: titles, flatlined: false });
      expect(damageOnAccess([...urticaAccess, { kind: "accessed", cardId: B, code: "30055" as CardCode }], B, heap)).toBeNull();
      expect(damageOnAccess(urticaAccess, B, heap)).toBeNull();
    });
  });

  it("shows the AI Runner's pending trash decision as deciding", () => {
    const beats = runBeatsFromEvents({
      events: [...runOnRd, { kind: "accessed", cardId: B, code: "30055" as CardCode }],
      action: runAction,
      viewAfter: viewWith({ pendingPrompt: { player: "runner", kind: "access-trash-decision", options: [], min: 1, max: 1, source: B } }),
      humanSide: "corp",
      attackedServer: null,
      promptSource: B,
    });
    expect(beats).toEqual([{ kind: "access", serverId: "rd", byHuman: false, cards: [{ cardId: B, code: "30055", outcome: { kind: "deciding" } }] }]);
  });

  it("turns a resolved trash decision into its own beat, reading the card from the view", () => {
    const beats = runBeatsFromEvents({
      events: [{ kind: "trashed", side: "corp", cardId: B, by: "runner" }, { kind: "breach-complete", serverId: "rd" }, complete()],
      action: { type: "resolve-prompt", optionId: "trash" } as Action,
      viewAfter: viewWith({ cards: { [B]: { code: "30055" as CardCode } } as unknown as PlayerView["cards"] }),
      humanSide: "runner",
      attackedServer: RD,
      promptSource: null,
    });
    expect(beats[0]).toEqual({ kind: "access", serverId: "rd", byHuman: true, cards: [{ cardId: B, code: "30055", outcome: { kind: "trashed" } }] });
    expect(beats[1]).toMatchObject({ kind: "result", outcome: "successful" });
  });

  it("names the ice whose subroutine ended the run", () => {
    const beats = runBeatsFromEvents({
      events: [
        { kind: "subroutine-resolved", iceId: ICE, index: 0 },
        { kind: "run-ends", successful: false },
        complete({ successful: false, serverId: "archives", accessCount: 0 }),
      ],
      action: { type: "continue-encounter" },
      viewAfter: viewWith(),
      humanSide: "runner",
      attackedServer: "archives" as ServerId,
      promptSource: null,
    });
    expect(beats).toEqual([{ kind: "result", serverId: "archives", byHuman: true, outcome: "failed", accessCount: 0, stoleAgenda: false, endedBy: ICE }]);
  });

  it("tells a jack-out apart from a failed run", () => {
    const beats = runBeatsFromEvents({
      events: [{ kind: "run-ends", successful: false }, complete({ successful: false, accessCount: 0 })],
      action: { type: "jack-out" },
      viewAfter: viewWith(),
      humanSide: "runner",
      attackedServer: RD,
      promptSource: null,
    });
    expect(beats).toEqual([{ kind: "result", serverId: "rd", byHuman: true, outcome: "jacked-out", accessCount: 0, stoleAgenda: false, endedBy: null }]);
  });

  it("produces nothing for events outside a run", () => {
    const events: GameEvent[] = [
      { kind: "clicked-credit", side: "runner" },
      { kind: "trashed", side: "corp", cardId: A, by: "runner" },
    ];
    expect(runBeatsFromEvents({ events, action: null, viewAfter: viewWith(), humanSide: "runner", attackedServer: null, promptSource: null })).toEqual([]);
  });
});

describe("runBeatDurationMs", () => {
  const cards = (count: number): AccessedCard[] =>
    Array.from({ length: count }, (_, i) => ({ cardId: `c-${i}` as InstanceId, code: null, outcome: { kind: "left" } }));
  const access = (byHuman: boolean, count: number): RunBeat => ({ kind: "access", serverId: RD, byHuman, cards: cards(count) });

  it("waits for the human on their own accesses", () => {
    expect(runBeatDurationMs(access(true, 1))).toBeNull();
    expect(runBeatDurationMs(access(true, 5))).toBeNull();
  });

  it("times out the AI's accesses, longer for more cards", () => {
    expect(runBeatDurationMs(access(false, 1))).toBe(1500);
    expect(runBeatDurationMs(access(false, 3))).toBe(2500);
    expect(runBeatDurationMs(access(false, 9))).toBe(3500);
  });

  it("gives a score its whole moment, whoever scored", () => {
    const score: RunBeat = { kind: "score", side: "corp", byHuman: true, cardId: A, code: null, points: 2, total: 2 };
    expect(runBeatDurationMs(score)).toBe(2400);
    expect(runBeatDurationMs({ ...score, side: "runner", byHuman: false })).toBe(2400);
  });

  it("times out every result banner", () => {
    const result: RunBeat = { kind: "result", serverId: RD, byHuman: true, outcome: "successful", accessCount: 1, stoleAgenda: false, endedBy: null };
    expect(runBeatDurationMs(result)).toBe(1600);
    expect(runBeatDurationMs({ ...result, byHuman: false })).toBe(1600);
  });
});

describe("run beat timer", () => {
  it("counts down to the beat's end", () => {
    const timer = startRunBeatTimer(1500, 1000);
    expect(runBeatTimerDueInMs(timer, 1000)).toBe(1500);
    expect(runBeatTimerDueInMs(timer, 2000)).toBe(500);
    expect(runBeatTimerDueInMs(timer, 9000)).toBe(0);
  });

  it("carries on with the time it had left after a hover", () => {
    const held = holdRunBeatTimer(startRunBeatTimer(1500, 0), 1000);
    expect(held).toMatchObject({ state: "held", remainingMs: 500 });
    const released = releaseRunBeatTimer(held, 3000);
    expect(released).toEqual({ state: "running", endsAt: 3500, holdLeftMs: RUN_BEAT_MAX_HOLD_MS - 2000 });
  });

  it("ends a hold that outlasts the cap, so a resting pointer can't stall the AI's turn", () => {
    const held = holdRunBeatTimer(startRunBeatTimer(1500, 0), 1000);
    expect(runBeatTimerDueInMs(held, 1000)).toBe(RUN_BEAT_MAX_HOLD_MS);
    const released = releaseRunBeatTimer(held, 1000 + RUN_BEAT_MAX_HOLD_MS + 60_000);
    expect(released).toMatchObject({ state: "running", holdLeftMs: 0 });
    expect(runBeatTimerDueInMs(released, 1000 + RUN_BEAT_MAX_HOLD_MS + 60_000)).toBe(500);
  });

  it("caps the hold across every hover of the same beat", () => {
    let timer = startRunBeatTimer(1500, 0);
    timer = releaseRunBeatTimer(holdRunBeatTimer(timer, 100), 100 + RUN_BEAT_MAX_HOLD_MS - 1000);
    timer = holdRunBeatTimer(timer, RUN_BEAT_MAX_HOLD_MS);
    expect(runBeatTimerDueInMs(timer, RUN_BEAT_MAX_HOLD_MS)).toBe(1000);
    timer = releaseRunBeatTimer(timer, RUN_BEAT_MAX_HOLD_MS + 1000);
    expect(timer.holdLeftMs).toBe(0);
    expect(holdRunBeatTimer(timer, RUN_BEAT_MAX_HOLD_MS + 1200)).toBe(timer);
  });

  it("ignores a hold while held and a release while running", () => {
    const running = startRunBeatTimer(1500, 0);
    expect(releaseRunBeatTimer(running, 500)).toBe(running);
    const held = holdRunBeatTimer(running, 500);
    expect(holdRunBeatTimer(held, 900)).toBe(held);
  });
});

describe("run result text", () => {
  const result = (extra: Partial<Extract<RunBeat, { kind: "result" }>>): Extract<RunBeat, { kind: "result" }> => ({
    kind: "result",
    serverId: RD,
    byHuman: true,
    outcome: "successful",
    accessCount: 2,
    stoleAgenda: true,
    endedBy: null,
    ...extra,
  });

  it("summarizes a successful run", () => {
    expect(runResultText(result({}), null)).toEqual({ headline: "Run successful", detail: "Your run on R&D · 2 cards accessed · agenda stolen" });
  });

  it("says what ended a failed run", () => {
    expect(runResultText(result({ outcome: "failed", byHuman: false, serverId: "archives" as ServerId }), "Ping")).toEqual({
      headline: "Run failed",
      detail: "Runner's run on Archives · ended by Ping",
    });
  });

  it("says where an untouched card ends up", () => {
    expect(accessOutcomeText({ kind: "left" }, "hq" as ServerId).caption).toBe("Goes back to HQ");
    expect(accessOutcomeText({ kind: "left" }, RD).caption).toBe("Stays in R&D");
  });
});

describe("runBeatPlacement", () => {
  const trashDecision = (player: "corp" | "runner") =>
    ({ player, kind: "access-trash-decision", options: [], min: 1, max: 1, source: B }) as PlayerView["pendingPrompt"];
  const placement = (viewer: "corp" | "runner", pendingPrompt: PlayerView["pendingPrompt"], winner: PlayerView["winner"] = null) =>
    runBeatPlacement(viewWith({ viewer, pendingPrompt, winner }));

  it("shows beats mid-table when the human has nothing to decide", () => {
    expect(placement("runner", null)).toBe("center");
    expect(placement("corp", null)).toBe("center");
  });

  it("sets the last card aside when the human Runner's next access decision opens", () => {
    expect(placement("runner", trashDecision("runner"))).toBe("aside");
  });

  it("sets the AI Runner's accesses aside when the human Corp has a decision", () => {
    const corpChoice = { player: "corp", kind: "effect-choice", options: [], min: 1, max: 1, source: null } as unknown as PlayerView["pendingPrompt"];
    expect(placement("corp", corpChoice)).toBe("aside");
  });

  it("leaves beats mid-table while the AI is the one deciding", () => {
    expect(placement("corp", trashDecision("runner"))).toBe("center");
  });

  it("leaves beats mid-table once the game is over", () => {
    expect(placement("runner", trashDecision("runner"), "corp")).toBe("center");
  });
});

describe("asideCardLayout", () => {
  it("stacks one or two cards in a column, then shrinks them into more columns", () => {
    expect(asideCardLayout(1)).toEqual({ columns: 1, cardWidthRem: 7 });
    expect(asideCardLayout(2)).toEqual({ columns: 1, cardWidthRem: 7 });
    expect(asideCardLayout(3)).toEqual({ columns: 2, cardWidthRem: 5.5 });
    expect(asideCardLayout(6)).toEqual({ columns: 2, cardWidthRem: 4.5 });
    expect(asideCardLayout(9)).toEqual({ columns: 3, cardWidthRem: 4 });
  });
});

describe("scoresInFlight", () => {
  const score = (id: number, side: "corp" | "runner", cardId: InstanceId, points: number) =>
    ({ id, kind: "score", side, byHuman: false, cardId, code: null, points, total: points }) as RunBeat & { id: number };
  const access = { id: 1, kind: "access", serverId: RD, byHuman: true, cards: [] } as RunBeat & { id: number };

  it("counts the side's queued scores, waiting behind the card they were stolen with", () => {
    expect(scoresInFlight([access, score(2, "runner", A, 2), score(3, "corp", B, 3)], "runner", null)).toEqual({ points: 2, cardIds: [A] });
    expect(scoresInFlight([access, score(2, "runner", A, 2), score(3, "corp", B, 3)], "corp", null)).toEqual({ points: 3, cardIds: [B] });
  });

  it("stops counting a score once it has landed", () => {
    expect(scoresInFlight([score(2, "runner", A, 2), score(3, "runner", B, 1)], "runner", 2)).toEqual({ points: 1, cardIds: [B] });
    expect(scoresInFlight([], "runner", 2)).toEqual({ points: 0, cardIds: [] });
  });
});
