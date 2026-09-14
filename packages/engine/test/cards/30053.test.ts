import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";

function install() {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const placed = putInHand(state, "corp", "30053");
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  return { state: installed.state, cardId: installedId(installed) };
}

describe("30053 Spin Doctor", () => {
  it("draws 2 cards when rezzed", () => {
    const { state, cardId } = install();
    const hqBefore = state.corp.hq.length;
    const result = apply(state, { type: "rez", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.hq.length).toBe(hqBefore + 2);
  });

  it("removes itself from the game (not to Archives) to shuffle up to 2 chosen Archives cards into R&D", () => {
    const { state, cardId } = install();
    const rezzed = apply(state, { type: "rez", cardId }).state;
    // Move a card to Archives so there's something to shuffle back.
    const archivesCardId = rezzed.corp.rd[0]!;
    const withArchives = {
      ...rezzed,
      corp: { ...rezzed.corp, rd: rezzed.corp.rd.slice(1), archivesFaceUp: [archivesCardId], archivesFaceDown: [] },
      cards: { ...rezzed.cards, [archivesCardId]: { ...rezzed.cards[archivesCardId]!, zone: { kind: "archives" as const, faceup: true } } },
    };
    const rdBefore = withArchives.corp.rd.length;

    const used = apply(withArchives, { type: "use-ability", cardId, abilityIndex: 0 });
    expect(used.error).toBeUndefined();
    // Not in Archives, not in any normal zone — removed from the game.
    expect(used.state.corp.archivesFaceUp).not.toContain(cardId);
    expect(used.state.corp.archivesFaceDown).not.toContain(cardId);
    for (const server of Object.values(used.state.corp.servers)) {
      expect(server.root).not.toContain(cardId);
    }
    expect((used.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual([archivesCardId, "done"]);

    const result = apply(used.state, { type: "resolve-prompt", optionId: archivesCardId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull(); // Archives is empty now
    expect(result.state.corp.rd.length).toBe(rdBefore + 1);
  });
});
