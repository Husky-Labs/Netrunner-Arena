import { newGame, view, type GameState, type InstanceId, type PlayerView, type Side } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { defaultGameSetup } from "./deck";
import { faceDownHeading, pileButtonLabel, pileContents, pileHeading, pileSize } from "./piles";

/** A view with the given piles, oldest card first as the engine keeps them. The Runner's face-down Archives cards are redacted, as `view()` does. */
function pilesView(viewer: Side, piles: { heap?: string[]; faceUp?: string[]; faceDown?: string[] }): PlayerView {
  const { heap = [], faceUp = [], faceDown = [] } = piles;
  const cards = Object.fromEntries([
    ...heap.map((id) => [id, { id, code: "30001", zone: { kind: "heap" } }]),
    ...faceUp.map((id) => [id, { id, code: "30002", zone: { kind: "archives", faceup: true } }]),
    ...faceDown.map((id) => [id, { id, code: viewer === "corp" ? "30003" : null, zone: { kind: "archives", faceup: false } }]),
  ]);
  return {
    viewer,
    cards,
    pendingPrompt: null,
    runner: { heap },
    corp: { archivesFaceUp: faceUp, archivesFaceDown: faceDown },
  } as unknown as PlayerView;
}

const ids = (cards: { id: InstanceId }[]) => cards.map((card) => card.id);

describe("pileContents", () => {
  it("lists the Heap most recently discarded first", () => {
    const contents = pileContents(pilesView("runner", { heap: ["h-old", "h-mid", "h-new"] }), "heap");
    expect(ids(contents.faceUp)).toEqual(["h-new", "h-mid", "h-old"]);
    expect(contents.faceDown).toEqual([]);
  });

  it("keeps Archives' face-up and face-down cards apart, each newest first", () => {
    const contents = pileContents(pilesView("corp", { faceUp: ["u1", "u2"], faceDown: ["d1", "d2", "d3"] }), "archives");
    expect(ids(contents.faceUp)).toEqual(["u2", "u1"]);
    expect(ids(contents.faceDown)).toEqual(["d3", "d2", "d1"]);
  });

  it("never reveals Archives' face-down cards to the Runner", () => {
    const setup = newGame(defaultGameSetup(1));
    const [down, up] = setup.corp.hq as [InstanceId, InstanceId];
    const state: GameState = {
      ...setup,
      corp: { ...setup.corp, hq: setup.corp.hq.slice(2), archivesFaceDown: [down], archivesFaceUp: [up] },
      cards: {
        ...setup.cards,
        [down]: { ...setup.cards[down]!, zone: { kind: "archives", faceup: false } },
        [up]: { ...setup.cards[up]!, zone: { kind: "archives", faceup: true } },
      },
    };

    const runner = pileContents(view(state, "runner"), "archives");
    expect(runner.faceDown.map((card) => card.code)).toEqual([null]);
    expect(runner.faceUp.map((card) => card.code)).toEqual([state.cards[up]!.code]);

    const corp = pileContents(view(state, "corp"), "archives");
    expect(corp.faceDown.map((card) => card.code)).toEqual([state.cards[down]!.code]);
  });
});

describe("pile labels", () => {
  it("counts every card in the pile, face down included", () => {
    const v = pilesView("runner", { heap: ["h1"], faceUp: ["u1"], faceDown: ["d1", "d2"] });
    expect(pileSize(v, "heap")).toBe(1);
    expect(pileSize(v, "archives")).toBe(3);
  });

  it("names the pile from the viewer's seat", () => {
    const runner = pilesView("runner", { heap: Array.from({ length: 12 }, (_, i) => `h${i}`), faceUp: ["u1"] });
    expect(pileButtonLabel(runner, "heap")).toBe("View your Heap, 12 cards");
    expect(pileButtonLabel(runner, "archives")).toBe("View the Corp's Archives, 1 card");

    const corp = pilesView("corp", { heap: ["h1"], faceUp: ["u1"], faceDown: ["d1"] });
    expect(pileButtonLabel(corp, "heap")).toBe("View the Runner's Heap, 1 card");
    expect(pileButtonLabel(corp, "archives")).toBe("View your Archives, 2 cards");
  });

  it("titles the viewer with the pile and its size", () => {
    expect(pileHeading(pilesView("runner", { heap: ["h1", "h2"] }), "heap")).toBe("Heap · 2 cards");
    expect(pileHeading(pilesView("corp", {}), "archives")).toBe("Archives · 0 cards");
  });

  it("says face-down cards are hidden only to the Runner", () => {
    expect(faceDownHeading(pilesView("corp", {}), 2)).toBe("Face down · 2");
    expect(faceDownHeading(pilesView("runner", {}), 2)).toBe("Face down · 2 · hidden from you");
  });
});
