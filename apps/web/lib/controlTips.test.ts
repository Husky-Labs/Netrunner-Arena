import { DECKS, deckCodes, getCard, type CardDef } from "@netrunner/data";
import type { Action, InstanceId, PlayerView, Side } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { actionTip, breakerStrengthTip, endTurnTip, handPeekTip, pileTip, runStepTip, serverTip, subroutinesTip } from "./controlTips";
import { GLOSSARY } from "./glossary";

const deckCards: CardDef[] = [...new Set(DECKS.flatMap((deck) => deckCodes(deck)))].map((code) => getCard(code));
const codeOf = (type: CardDef["typeCode"]) => deckCards.find((def) => def.typeCode === type)!.code;
const entryIds = new Set<string>(GLOSSARY.map((entry) => entry.id));

interface Overrides {
  viewer?: Side;
  run?: { phase: string; approachIndex: number } | null;
  cards?: Record<string, { code: string | null }>;
  corp?: Partial<{ hq: string[]; rd: string[]; archivesFaceUp: string[]; archivesFaceDown: string[]; servers: Record<string, { ice: string[] }> }>;
  runner?: Partial<{ stack: string[]; heap: string[]; grip: string[] }>;
}

function tableView({ viewer = "runner", run = null, cards = {}, corp = {}, runner = {} }: Overrides = {}): PlayerView {
  return {
    viewer,
    run,
    cards,
    corp: { hq: [], rd: [], archivesFaceUp: [], archivesFaceDown: [], servers: {}, ...corp },
    runner: { stack: [], heap: [], grip: [], ...runner },
  } as unknown as PlayerView;
}

const cards = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);
const id = (s: string) => s as InstanceId;

describe("action tips", () => {
  const view = tableView({
    run: { phase: "encounter-ice", approachIndex: 1 },
    cards: { ice: { code: codeOf("ice") }, program: { code: codeOf("program") }, operation: { code: codeOf("operation") }, event: { code: codeOf("event") } },
  });
  const every: Action[] = [
    { type: "click-credit" },
    { type: "click-draw" },
    { type: "click-install", cardId: id("program") },
    { type: "use-ability", cardId: id("program"), abilityIndex: 0 },
    { type: "click-advance", cardId: id("ice") },
    { type: "click-trash-resource", targetId: id("program") },
    { type: "click-remove-tag" },
    { type: "click-purge" },
    { type: "play", cardId: id("event") },
    { type: "rez", cardId: id("ice") },
    { type: "score", cardId: id("ice") },
    { type: "run", serverId: "hq" },
    { type: "no-rez" },
    { type: "pass" },
    { type: "break-subroutines", breakerId: id("program"), abilityIndex: 0 },
    { type: "pump-strength", breakerId: id("program"), abilityIndex: 1 },
    { type: "continue-encounter" },
    { type: "jack-out" },
    { type: "continue-movement" },
  ];

  it("explains every action on the table, linked to a real glossary entry", () => {
    for (const action of every) {
      const tip = actionTip(view, action);
      expect(tip?.text, action.type).toMatch(/\.$/);
      expect(entryIds.has(tip!.learnMore), action.type).toBe(true);
    }
    expect(actionTip(view, { type: "resolve-prompt", optionId: null })).toBeNull();
  });

  it("describes installing by card type", () => {
    const install = (key: string) => actionTip(view, { type: "click-install", cardId: id(key) })!;
    expect(install("ice")).toMatchObject({ learnMore: "ice", text: expect.stringContaining("1 credit for each piece of ice already protecting") });
    expect(install("program")).toMatchObject({ learnMore: "program", text: expect.stringContaining("memory units") });
  });

  it("says where a played card goes", () => {
    expect(actionTip(view, { type: "play", cardId: id("operation") })!.text).toContain("goes to Archives");
    expect(actionTip(view, { type: "play", cardId: id("event") })!.text).toContain("goes to your heap");
  });

  it("says what a run on each kind of server accesses", () => {
    const run = (serverId: string) => actionTip(view, { type: "run", serverId } as Action)!.text;
    expect(run("hq")).toBe("Spend a click to make a run on HQ. Get past its ice, and you access 1 random card from the Corp's hand.");
    expect(run("rd")).toContain("the top card of R&D");
    expect(run("archives")).toContain("every card in Archives");
    expect(run("remote-0")).toContain("make a run on Remote 1");
  });

  it("warns the Corp that drawing from an empty R&D loses", () => {
    expect(actionTip(tableView({ viewer: "corp" }), { type: "click-draw" })!.text).toContain("empty R&D loses the game");
    expect(actionTip(view, { type: "click-draw" })!.text).toContain("your stack into your grip");
  });

  it("follows where the run is for Continue and Don't rez", () => {
    const at = (phase: string, approachIndex: number) => tableView({ run: { phase, approachIndex } });
    expect(actionTip(at("movement", 1), { type: "continue-movement" })!.text).toBe("Move past this ice to the next piece.");
    expect(actionTip(at("movement", 0), { type: "continue-movement" })!.text).toContain("Move on to the server");
    expect(actionTip(at("approach-server", 0), { type: "no-rez" })!.text).toContain("the run succeeds");
    expect(actionTip(at("approach-ice", 0), { type: "no-rez" })!.text).toContain("passes it without an encounter");
  });
});

describe("run tips", () => {
  it("names the current step of the run", () => {
    expect(runStepTip(tableView())).toBeNull();
    expect(runStepTip(tableView({ run: { phase: "encounter-ice", approachIndex: 0 } }))).toMatchObject({
      learnMore: "encounter",
      text: expect.stringMatching(/^Encountering ice/),
    });
    expect(runStepTip(tableView({ run: { phase: "success", approachIndex: 0 } }))?.learnMore).toBe("breach");
  });

  it("gives the ice's strength with its subroutines when it's known", () => {
    expect(subroutinesTip(3).text).toContain("strength is 3");
    expect(subroutinesTip(null).text).toBe("Each subroutine fires at the end of the encounter unless it's broken.");
  });

  it("tells a breaker how far it is from breaking", () => {
    expect(breakerStrengthTip("Cleaver", 3, 2).text).toBe("Cleaver's strength is 3, and this ice's is 2: strong enough to break its subroutines.");
    expect(breakerStrengthTip("Cleaver", 1, 4).text).toBe("Cleaver's strength is 1, and this ice's is 4. Boost it by 3 before it can break anything.");
  });
});

describe("pile, server and hand tips", () => {
  it("counts each pile, for its owner or the opponent", () => {
    const runnerView = tableView({ runner: { stack: cards(25), heap: cards(1) } });
    expect(pileTip(runnerView, "stack").text).toBe("Your deck, with 25 cards. Drawing its top card costs a click.");
    expect(pileTip(runnerView, "heap").text).toBe("Your discard pile, with 1 card. Click it to look through them.");
    expect(pileTip(tableView({ viewer: "corp" }), "heap").text).toBe("The Runner's discard pile, with 0 cards.");
    expect(pileTip(runnerView, "hq").text).toMatch(/^The Corp's hand, with 0 cards\./);
  });

  it("counts face-down cards in Archives", () => {
    const view = tableView({ corp: { archivesFaceUp: cards(2), archivesFaceDown: cards(1) } });
    expect(pileTip(view, "archives").text).toMatch(/^The Corp's discard pile, with 3 cards \(1 face down\)\./);
  });

  it("says what protects a server and what a run on it accesses", () => {
    const view = tableView({ corp: { servers: { "remote-0": { ice: cards(2) }, hq: { ice: [] } } } });
    expect(serverTip(view, "remote-0")).toEqual({
      text: "Remote 1: a remote server, holding at most one agenda or asset plus any upgrades. 2 pieces of ice protect it, and a successful run on it accesses every card in its root.",
      learnMore: "remote-server",
    });
    expect(serverTip(view, "hq").text).toContain("No ice protects it, and a successful run on it accesses 1 random card from the Corp's hand.");
  });

  it("explains the opponent's hand", () => {
    expect(handPeekTip(tableView({ corp: { hq: cards(5) } }), "corp").text).toMatch(/^The Corp's hand \(HQ\), with 5 cards you can't see\./);
    expect(handPeekTip(tableView({ viewer: "corp", runner: { grip: cards(1) } }), "runner").learnMore).toBe("grip");
  });

  it("spends leftover clicks on credits at End Turn", () => {
    expect(endTurnTip(2).text).toBe(
      "End your turn: the 2 clicks you have left become 2 credits. Then, holding more cards than your maximum hand size, you discard down to it."
    );
    expect(endTurnTip(0).text).toMatch(/^End your turn\. Then/);
  });
});
