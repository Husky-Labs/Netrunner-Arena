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

export function canAfford(state: GameState, side: Side, cost: ClickCreditCost): boolean {
  const player = playerOf(state, side);
  return player.clicks >= cost.clicks && player.credits >= cost.credits;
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
  return {
    ...state,
    runner: {
      ...state.runner,
      clicks: state.runner.clicks - cost.clicks,
      credits: state.runner.credits - cost.credits,
    },
  };
}

export function gainCredits(state: GameState, side: Side, amount: number): GameState {
  if (side === "corp") return { ...state, corp: { ...state.corp, credits: state.corp.credits + amount } };
  return { ...state, runner: { ...state.runner, credits: state.runner.credits + amount } };
}
