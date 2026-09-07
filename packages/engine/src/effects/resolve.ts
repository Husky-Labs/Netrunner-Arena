import { drawForCorp, drawForRunner } from "../actions/draw.js";
import { gainCredits } from "../actions/costs.js";
import type { GameEvent } from "../actions/types.js";
import type { GameState } from "../state/game.js";
import { moveCard } from "../state/zones.js";
import { nextInt } from "../util/rng.js";
import type { Effect } from "./types.js";

/** Ends the run immediately from any phase (spec §6.4) — an interrupt, not a return value. */
export function endRun(state: GameState, successful: boolean): { state: GameState; events: GameEvent[] } {
  if (!state.run) return { state, events: [] };
  const next: GameState = { ...state, run: { ...state.run, phase: "run-ends", successful } };
  return { state: next, events: [{ kind: "run-ends", successful }] };
}

/**
 * Damage (CR §10.4): trashes `amount` cards chosen at RANDOM from the
 * Runner's grip. If the grip has fewer cards than the damage dealt, the
 * Runner is flatlined immediately (spec §5.4) — this is a continuous state
 * check, not deferred to a phase boundary.
 */
function dealDamage(state: GameState, amount: number): { state: GameState; events: GameEvent[] } {
  if (amount <= 0) return { state, events: [] };
  if (amount > state.runner.grip.length) {
    return { state: { ...state, winner: "corp" }, events: [{ kind: "flatlined", cause: "damage" }] };
  }
  let current = state;
  const events: GameEvent[] = [];
  let remaining = [...state.runner.grip];
  for (let i = 0; i < amount; i++) {
    const draw = nextInt(current.rng, remaining.length);
    current = { ...current, rng: draw.state };
    const cardId = remaining[draw.value]!;
    remaining = remaining.filter((id) => id !== cardId);
    current = moveCard(current, cardId, { kind: "heap" });
    events.push({ kind: "damage-trashed", cardId });
  }
  return { state: current, events };
}

/** Interprets one Effect against `state` (spec §7.2 — effects are data, the engine resolves them). */
export function resolveEffect(state: GameState, effect: Effect): { state: GameState; events: GameEvent[] } {
  switch (effect.kind) {
    case "endTheRun":
      return endRun(state, false);
    case "gainCredits":
      return {
        state: gainCredits(state, effect.side, effect.amount),
        events: [{ kind: "gained-credits", side: effect.side, amount: effect.amount }],
      };
    case "loseCredits":
      return {
        state: gainCredits(state, effect.side, -effect.amount),
        events: [{ kind: "lost-credits", side: effect.side, amount: effect.amount }],
      };
    case "netDamage":
      return dealDamage(state, effect.amount);
    case "meatDamage":
      return dealDamage(state, effect.amount);
    case "drawCards":
      return effect.side === "corp" ? drawForCorp(state, effect.amount) : drawForRunner(state, effect.amount);
    case "gainClicks": {
      const next: GameState =
        effect.side === "corp"
          ? { ...state, corp: { ...state.corp, clicks: state.corp.clicks + effect.amount } }
          : { ...state, runner: { ...state.runner, clicks: state.runner.clicks + effect.amount } };
      return { state: next, events: [{ kind: "gained-clicks", side: effect.side, amount: effect.amount }] };
    }
    case "sequence": {
      let current = state;
      const events: GameEvent[] = [];
      for (const step of effect.effects) {
        const result = resolveEffect(current, step);
        current = result.state;
        events.push(...result.events);
        if (current.run?.phase === "run-ends" || current.winner !== null) break;
      }
      return { state: current, events };
    }
  }
}
