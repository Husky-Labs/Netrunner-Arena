import { getCard } from "@netrunner/data";
import { newGame, view, type InstanceId, type PlayerView, type RunState, type ServerId, type Side } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { defaultGameSetup } from "./deck";
import { EXAMPLE_ADVANCEMENTS, HINT_IDS, HOW_TO_PLAY, currentHint, hint } from "./firstGame";
import { GLOSSARY } from "./glossary";

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
const none = new Set<string>();

/** A view of a fresh game, between turns, with the given player active and nothing pending. */
function calmView(side: Side, active: Side = side): PlayerView {
  const v = view(newGame(defaultGameSetup(1)), side);
  return { ...v, pendingPrompt: null, run: null, turn: { ...v.turn, activePlayer: active, phase: "main" as PlayerView["turn"]["phase"] } };
}

const aRun = { attackedServer: "hq" as ServerId } as RunState;

describe("How to play", () => {
  it("is short enough to read in about a minute", () => {
    const total = HOW_TO_PLAY.reduce((sum, section) => sum + words(section.text), 0);
    expect(total).toBeLessThan(300);
    for (const section of HOW_TO_PLAY) expect(words(section.text), section.heading).toBeLessThanOrEqual(60);
  });

  it("links every part to glossary entries that exist", () => {
    const ids = new Set(GLOSSARY.map((entry) => entry.id));
    for (const section of HOW_TO_PLAY) {
      expect(section.terms.length, section.heading).toBeGreaterThan(0);
      for (const term of section.terms) expect(ids.has(term), term).toBe(true);
    }
  });

  it("gives every step an example with short captions", () => {
    expect(new Set(HOW_TO_PLAY.map((section) => section.example)).size).toBe(HOW_TO_PLAY.length);
    for (const section of HOW_TO_PLAY) {
      expect(section.frames.length, section.heading).toBeGreaterThanOrEqual(2);
      for (const caption of section.frames) expect(words(caption), caption).toBeLessThanOrEqual(12);
    }
  });

  it("captions its examples with the starter cards' own numbers", () => {
    const captions = HOW_TO_PLAY.flatMap((section) => section.frames).join(" | ");
    expect(captions).toContain("Click and 3 credits: install Cleaver");
    expect(captions).toContain("Score Offworld Office: 2 points");
    expect(captions).toContain("Palisade blocks the way");
    expect(captions).toContain("a click and 5 credits");
    const corp = HOW_TO_PLAY.find((section) => section.example === "corp")!;
    expect(corp.frames).toHaveLength(EXAMPLE_ADVANCEMENTS + 3);
    expect(corp.frames.at(-2)).toBe(`Advance it: ${EXAMPLE_ADVANCEMENTS} of ${EXAMPLE_ADVANCEMENTS} counters`);
  });

  it("states the current rules' numbers", () => {
    const text = HOW_TO_PLAY.map((section) => section.text).join(" ");
    expect(text).toContain("7 agenda points");
    expect(text).toContain("3 clicks");
    expect(text).toContain("Runner 4");
  });
});

describe("first-game hints", () => {
  it("are each short and link only to glossary entries that exist", () => {
    const ids = new Set(GLOSSARY.map((entry) => entry.id));
    for (const id of HINT_IDS) {
      const h = hint(id);
      expect(words(h.text), id).toBeLessThanOrEqual(50);
      for (const term of h.terms) expect(ids.has(term), term).toBe(true);
    }
  });

  it("stay out of the way of the mulligan, which explains itself", () => {
    const v = view(newGame(defaultGameSetup(1)), "corp");
    expect(v.pendingPrompt?.kind).toBe("mulligan");
    expect(currentHint(v, "corp", true, none)).toBeNull();
  });

  it("say what to do on your own turn, for each side", () => {
    expect(currentHint(calmView("runner"), "runner", true, none)?.id).toBe("runner-turn");
    expect(currentHint(calmView("corp"), "corp", true, none)?.id).toBe("corp-turn");
  });

  it("stay quiet on the AI's turn", () => {
    expect(currentHint(calmView("runner", "corp"), "runner", false, none)).toBeNull();
    expect(currentHint(calmView("corp", "runner"), "corp", false, none)).toBeNull();
  });

  it("explain a run to the Runner making it and to the Corp defending", () => {
    expect(currentHint({ ...calmView("runner"), run: aRun }, "runner", true, none)?.id).toBe("runner-run");
    expect(currentHint({ ...calmView("corp", "runner"), run: aRun }, "corp", true, none)?.id).toBe("corp-defend");
  });

  it("come up for the Corp's installed agenda ahead of the turn hint", () => {
    const v = calmView("corp");
    const agendaId = v.corp.hq.find((id) => {
      const code = v.cards[id]?.code;
      return code != null && getCard(code).typeCode === "agenda";
    });
    expect(agendaId).toBeDefined();
    const id = agendaId as InstanceId;
    const remote = { kind: "remote" as const, remoteId: "remote-1", ice: [], root: [id] };
    const withAgenda = { ...v, corp: { ...v.corp, servers: { ...v.corp.servers, ["remote-1" as ServerId]: remote } } } as PlayerView;
    expect(currentHint(withAgenda, "corp", true, none)?.id).toBe("corp-agenda");
    expect(currentHint(withAgenda, "corp", true, new Set(["corp-agenda"]))?.id).toBe("corp-turn");
    expect(currentHint(v, "corp", true, new Set(["corp-turn"]))).toBeNull();
  });

  it("don't come back once dismissed, or once the game is over", () => {
    expect(currentHint(calmView("runner"), "runner", true, new Set(["runner-turn"]))).toBeNull();
    expect(currentHint({ ...calmView("runner"), winner: "corp" }, "runner", true, none)).toBeNull();
  });
});
