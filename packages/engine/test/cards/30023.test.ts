import { getCard } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function toCorpTurn(state: ReturnType<typeof fastForwardToRunnerTurn>) {
  let s = state;
  for (let i = 0; i < 50 && !(s.turn.activePlayer === "corp" && !s.pendingPrompt); i++) {
    s = s.pendingPrompt ? apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state : apply(s, { type: "click-credit" }).state;
  }
  return s;
}

function printedCost(code: string): number {
  const def = getCard(code as never);
  return "cost" in def ? (def.cost ?? 0) : 0;
}

describe("30023 Pantograph", () => {
  it("grants +1 memory unit on install", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30023");
    const muBefore = state.runner.memoryUnits.available;
    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.memoryUnits.available).toBe(muBefore + 1);
  });

  it("gains 1 credit when the Corp scores an agenda", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30023");
    let s = apply(state, { type: "click-install", cardId }).state;
    s = toCorpTurn(s);
    const { state: prepared, cardId: agendaId } = installAndPrepareToScore(s, "30067");
    const creditsBefore = prepared.runner.credits;
    const result = apply(prepared, { type: "score", cardId: agendaId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(creditsBefore + 1);
  });

  it("offers a real choice of which grip card to install after scoring, paying its install cost", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30023");
    let s = apply(state, { type: "click-install", cardId }).state;
    const withProgram = putInHand(s, "runner", "30008"); // Leech
    s = toCorpTurn(withProgram.state);
    const { state: prepared, cardId: agendaId } = installAndPrepareToScore(s, "30067");
    const result = apply(prepared, { type: "score", cardId: agendaId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt?.kind).toBe("effect-choice");
    const options = result.state.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id)).toContain(withProgram.cardId);
    expect(options.map((o) => o.id)).toContain("decline");

    const installed = apply(result.state, { type: "resolve-prompt", optionId: withProgram.cardId });
    expect(installed.error).toBeUndefined();
    expect(installed.state.runner.rig.programs).toContain(withProgram.cardId);
    expect(installed.state.runner.credits).toBe(result.state.runner.credits - printedCost("30008"));
  });

  it("doesn't offer a grip card the Runner can't pay for", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30023");
    let s = apply(state, { type: "click-install", cardId }).state;
    const carmen = putInHand(s, "runner", "30015"); // Carmen
    expect(printedCost("30015")).toBeGreaterThan(1);
    s = toCorpTurn(carmen.state);
    s = { ...s, runner: { ...s.runner, credits: 0, grip: [carmen.cardId] } };
    const { state: prepared, cardId: agendaId } = installAndPrepareToScore(s, "30067");
    const result = apply(prepared, { type: "score", cardId: agendaId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.credits).toBe(1); // Pantograph's credit, not enough for Carmen
    expect(result.state.pendingPrompt).toBeNull();
  });

  it("can be declined, leaving the grip untouched", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30023");
    let s = apply(state, { type: "click-install", cardId }).state;
    const withProgram = putInHand(s, "runner", "30008");
    s = toCorpTurn(withProgram.state);
    const { state: prepared, cardId: agendaId } = installAndPrepareToScore(s, "30067");
    const result = apply(prepared, { type: "score", cardId: agendaId });
    const declined = apply(result.state, { type: "resolve-prompt", optionId: "decline" });
    expect(declined.error).toBeUndefined();
    expect(declined.state.runner.grip).toContain(withProgram.cardId);
    expect(declined.state.pendingPrompt).toBeNull();
  });

  it("does not offer the choice at all if nothing in the grip is eligible", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30023");
    let s = apply(state, { type: "click-install", cardId }).state;
    s = { ...s, runner: { ...s.runner, grip: [] } };
    s = toCorpTurn(s);
    const { state: prepared, cardId: agendaId } = installAndPrepareToScore(s, "30067");
    const result = apply(prepared, { type: "score", cardId: agendaId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull();
  });
});
