import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function installAndAdvance(count: number) {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const placed = putInHand(state, "corp", "30061");
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
  const cardId = installedId(installed);
  let s = apply(installed.state, { type: "rez", cardId }).state;
  for (let i = 0; i < count; i++) {
    s = apply(s, { type: "click-advance", cardId }).state;
  }
  return { state: s, cardId };
}

function toNextCorpTurn(state: ReturnType<typeof installAndAdvance>["state"]) {
  let s = fastForwardToRunnerTurn(state);
  const startingTurn = s.turn.turnNumber;
  for (let i = 0; i < 20 && !(s.turn.turnNumber > startingTurn && s.turn.activePlayer === "corp"); i++) {
    if (s.pendingPrompt) {
      s = apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state;
      continue;
    }
    const result = apply(s, { type: "click-credit" });
    if (result.error) break;
    s = result.state;
  }
  return s;
}

describe("30061 Clearinghouse", () => {
  it("offers a real choice at the start of the Corp's turn once rezzed", () => {
    const { state } = installAndAdvance(2);
    const s = toNextCorpTurn(state);
    expect(s.pendingPrompt?.kind).toBe("effect-choice");
    const options = s.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["keep", "trash-for-damage"]);
  });

  it("says how much meat damage trashing it would do, from its counters when it asks", () => {
    const { state } = installAndAdvance(2);
    const s = toNextCorpTurn(state);
    expect(s.pendingPrompt?.text).toBe("Clearinghouse: trash it to do 2 meat damage?");
    const options = s.pendingPrompt!.options as readonly { id: string; label: string }[];
    expect(options.find((o) => o.id === "trash-for-damage")?.label).toBe("Trash to do 2 meat damage");
  });

  it("deals meat damage equal to hosted advancement counters and trashes itself when that option is chosen", () => {
    const { state, cardId } = installAndAdvance(2);
    const s = toNextCorpTurn(state);
    const result = apply(s, { type: "resolve-prompt", optionId: "trash-for-damage" });
    expect(result.error).toBeUndefined();
    expect(s.runner.grip.length - result.state.runner.grip.length).toBe(2);
    for (const server of Object.values(result.state.corp.servers)) {
      expect(server.root).not.toContain(cardId);
    }
  });

  it("is trashed even when its damage flatlines the Runner, and the log shows the damage", () => {
    const { state, cardId } = installAndAdvance(2);
    let s = toNextCorpTurn(state);
    s = { ...s, runner: { ...s.runner, grip: s.runner.grip.slice(0, 1) } };
    const result = apply(s, { type: "resolve-prompt", optionId: "trash-for-damage" });
    expect(result.error).toBeUndefined();
    expect(result.state.winner).toBe("corp");
    expect(result.state.runner.grip).toEqual([]);
    expect(result.state.corp.archivesFaceUp).toContain(cardId);
    const kinds = result.events.map((e) => e.kind);
    expect(kinds.indexOf("trashed")).toBeLessThan(kinds.indexOf("damage-trashed"));
    expect(kinds).toContain("flatlined");
  });

  it("stays installed and does nothing if kept", () => {
    const { state, cardId } = installAndAdvance(2);
    const s = toNextCorpTurn(state);
    const result = apply(s, { type: "resolve-prompt", optionId: "keep" });
    expect(result.error).toBeUndefined();
    let found = false;
    for (const server of Object.values(result.state.corp.servers)) {
      if (server.root.includes(cardId)) found = true;
    }
    expect(found).toBe(true);
  });
});
