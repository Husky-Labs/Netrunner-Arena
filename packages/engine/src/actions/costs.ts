import type { GameState } from "../state/game.js";
import type { CorpState, RunnerState } from "../state/player.js";
import type { Side } from "../state/side.js";

export interface ClickCreditCost {
  clicks: number;
  credits: number;
}

function playerOf(state: GameState, side: Side): CorpState | RunnerState {
  return side === "corp" ? state.corp : state.runner;
}

/**
 * Credits the Runner can spend on a cost right now: their credit pool plus
 * the current run's credits (`RunState.runCredits`, e.g. Overclock's). For
 * paying costs only — anything that checks or counts the Runner's credits
 * (conditions, "lose credits") reads `runner.credits` alone.
 */
export function runnerSpendableCredits(state: GameState): number {
  return state.runner.credits + (state.run?.runCredits ?? 0);
}

export function canPayRunnerCredits(state: GameState, amount: number): boolean {
  return runnerSpendableCredits(state) >= amount;
}

/** Pays `amount` credits of a Runner cost, spending the run's credits first and then the credit pool. Callers must check `canPayRunnerCredits` first. */
export function payRunnerCredits(state: GameState, amount: number): GameState {
  const fromRun = Math.min(amount, state.run?.runCredits ?? 0);
  const next: GameState = fromRun > 0 ? { ...state, run: { ...state.run!, runCredits: state.run!.runCredits - fromRun } } : state;
  return { ...next, runner: { ...next.runner, credits: next.runner.credits - (amount - fromRun) } };
}

export function canAfford(state: GameState, side: Side, cost: ClickCreditCost): boolean {
  const player = playerOf(state, side);
  const credits = side === "corp" ? player.credits >= cost.credits : canPayRunnerCredits(state, cost.credits);
  return player.clicks >= cost.clicks && credits;
}

/** Deducts clicks/credits. Throws if unaffordable — callers must check `canAfford` first (spec: legalActions is authoritative). */
export function payClickCredit(state: GameState, side: Side, cost: ClickCreditCost): GameState {
  if (!canAfford(state, side, cost)) {
    throw new Error(`${side} cannot afford ${cost.clicks} click(s) / ${cost.credits} credit(s)`);
  }
  if (side === "corp") {
    return {
      ...state,
      corp: { ...state.corp, clicks: state.corp.clicks - cost.clicks, credits: state.corp.credits - cost.credits },
    };
  }
  const paid = payRunnerCredits(state, cost.credits);
  return { ...paid, runner: { ...paid.runner, clicks: paid.runner.clicks - cost.clicks } };
}

export function gainCredits(state: GameState, side: Side, amount: number): GameState {
  if (side === "corp") return { ...state, corp: { ...state.corp, credits: state.corp.credits + amount } };
  return { ...state, runner: { ...state.runner, credits: state.runner.credits + amount } };
}
