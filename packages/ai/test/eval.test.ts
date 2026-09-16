import { moveCard, view, type GameState, type PlayerView } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { evaluate, evaluateSimple } from "../src/eval.js";
import { baselineGame } from "./helpers/testGame.js";

describe("evaluate/evaluateSimple", () => {
  it("terminal states dominate: a win for `side` scores far above any non-terminal state", () => {
    const state = baselineGame();
    const corpView = view(state, "corp");
    const nonTerminal = evaluate(corpView, "corp");
    const corpWins = evaluate({ ...corpView, winner: "corp" }, "corp");
    const runnerWins = evaluate({ ...corpView, winner: "runner" }, "corp");

    expect(corpWins).toBeGreaterThan(nonTerminal + 500_000);
    expect(runnerWins).toBeLessThan(nonTerminal - 500_000);
    expect(runnerWins).toBeLessThan(0);
  });

  it("evaluateSimple also treats terminal states as dominant", () => {
    const state = baselineGame();
    const runnerView = view(state, "runner");
    const nonTerminal = evaluateSimple(runnerView, "runner");
    const runnerWins = evaluateSimple({ ...runnerView, winner: "runner" }, "runner");
    const corpWins = evaluateSimple({ ...runnerView, winner: "corp" }, "runner");

    expect(runnerWins).toBeGreaterThan(nonTerminal + 500_000);
    expect(corpWins).toBeLessThan(-500_000);
  });

  it("more of the opponent's agenda points strictly lowers the Corp's score", () => {
    const state = baselineGame();
    const corpView = view(state, "corp");
    const before = evaluate(corpView, "corp");
    const withRunnerScoring = evaluate({ ...corpView, runner: { ...corpView.runner, agendaPoints: corpView.runner.agendaPoints + 3 } }, "corp");
    expect(withRunnerScoring).toBeLessThan(before);
  });

  it("more Runner credits strictly raises the Runner's score, all else equal", () => {
    const state = baselineGame();
    const runnerView = view(state, "runner");
    const before = evaluate(runnerView, "runner");
    const withMoreCredits = evaluate({ ...runnerView, runner: { ...runnerView.runner, credits: runnerView.runner.credits + 10 } }, "runner");
    expect(withMoreCredits).toBeGreaterThan(before);
  });

  it("doesn't value a run's own credits (Overclock's) as lasting credits", () => {
    const state = baselineGame();
    const runnerView = view(state, "runner");
    const run = { runCredits: 5 } as unknown as NonNullable<PlayerView["run"]>;
    expect(evaluate({ ...runnerView, run }, "runner")).toBe(evaluate(runnerView, "runner"));
  });

  it("values unrezzed ice more when the Corp can afford to rez it (issue #40)", () => {
    const state = baselineGame();
    const branId = [...state.corp.hq, ...state.corp.rd].find((id) => state.cards[id]!.code === "30039"); // Brân 1.0, rez cost 6
    if (!branId) throw new Error("no Brân 1.0 in the Corp's deck");
    const iced = moveCard(state, branId, { kind: "server-ice", serverId: "hq" });
    const withCredits = (s: GameState, credits: number) => evaluate(view({ ...s, corp: { ...s.corp, credits } }, "corp"), "corp");
    const iceWorth = (credits: number) => withCredits(iced, credits) - withCredits(moveCard(state, branId, { kind: "rd" }), credits);
    expect(iceWorth(6)).toBeGreaterThan(iceWorth(5) + 1);
  });
});
