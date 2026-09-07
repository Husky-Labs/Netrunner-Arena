import { drawForCorp, drawForRunner } from "../actions/draw.js";
import { gainCredits } from "../actions/costs.js";
import type { GameEvent } from "../actions/types.js";
import type { GameState } from "../state/game.js";
import { moveCard } from "../state/zones.js";
import { nextInt } from "../util/rng.js";
import type { Condition, Effect } from "./types.js";

export function evaluateCondition(state: GameState, condition: Condition): boolean {
  switch (condition.kind) {
    case "clicksRemaining": {
      const player = condition.side === "corp" ? state.corp : state.runner;
      return player.clicks >= condition.atLeast;
    }
    case "runnerTagged":
      return state.runner.tags > 0;
    case "runnerCreditsAtMost":
      return state.runner.credits <= condition.amount;
    case "hqNonEmpty":
      return state.corp.hq.length > 0;
    case "archivesFaceDownNonEmpty":
      return state.corp.archivesFaceDown.length > 0;
    case "not":
      return !evaluateCondition(state, condition.condition);
  }
}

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
    case "loseCredits": {
      // Losing credits you don't have just takes what's there — never goes negative.
      const player = effect.side === "corp" ? state.corp : state.runner;
      const amount = Math.min(effect.amount, player.credits);
      return {
        state: gainCredits(state, effect.side, -amount),
        events: [{ kind: "lost-credits", side: effect.side, amount }],
      };
    }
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
    case "loseClicks": {
      const next: GameState =
        effect.side === "corp"
          ? { ...state, corp: { ...state.corp, clicks: Math.max(0, state.corp.clicks - effect.amount) } }
          : { ...state, runner: { ...state.runner, clicks: Math.max(0, state.runner.clicks - effect.amount) } };
      return { state: next, events: [{ kind: "lost-clicks", side: effect.side, amount: effect.amount }] };
    }
    case "giveTag":
      return {
        state: { ...state, runner: { ...state.runner, tags: state.runner.tags + effect.amount } },
        events: [{ kind: "tagged", amount: effect.amount }],
      };
    case "removeTag": {
      const amount = Math.min(effect.amount, state.runner.tags);
      return {
        state: { ...state, runner: { ...state.runner, tags: state.runner.tags - amount } },
        events: [{ kind: "tag-removed", amount }],
      };
    }
    case "modifyMaxHandSize": {
      const next: GameState =
        effect.side === "corp"
          ? { ...state, corp: { ...state.corp, handSizeModifier: state.corp.handSizeModifier + effect.amount } }
          : { ...state, runner: { ...state.runner, handSizeModifier: state.runner.handSizeModifier + effect.amount } };
      return { state: next, events: [{ kind: "max-hand-size-modified", side: effect.side, amount: effect.amount }] };
    }
    case "trashRandomInstalledRunnerCard": {
      const rig = state.runner.rig;
      const types = effect.cardTypes ?? (["program", "hardware", "resource"] as const);
      const pool = types.flatMap((t) => (t === "program" ? rig.programs : t === "hardware" ? rig.hardware : rig.resources));
      if (pool.length === 0) return { state, events: [] };
      const draw = nextInt(state.rng, pool.length);
      const cardId = pool[draw.value]!;
      const next = moveCard({ ...state, rng: draw.state }, cardId, { kind: "heap" });
      return { state: next, events: [{ kind: "trashed", side: "runner", cardId, by: "corp" }] };
    }
    case "moveRandomCardArchivesToHQ": {
      const pool = [...state.corp.archivesFaceUp, ...state.corp.archivesFaceDown];
      if (pool.length === 0) return { state, events: [] };
      const draw = nextInt(state.rng, pool.length);
      const cardId = pool[draw.value]!;
      const next = moveCard({ ...state, rng: draw.state }, cardId, { kind: "hq" });
      return { state: next, events: [{ kind: "moved-to-hq", cardId }] };
    }
    case "trashRandomFromHQ": {
      let current = state;
      const events: GameEvent[] = [];
      for (let i = 0; i < effect.count; i++) {
        const hq = current.corp.hq;
        if (hq.length === 0) break;
        const draw = nextInt(current.rng, hq.length);
        current = { ...current, rng: draw.state };
        const cardId = hq[draw.value]!;
        current = moveCard(current, cardId, { kind: "archives", faceup: true });
        events.push({ kind: "trashed", side: "corp", cardId, by: "corp" });
      }
      return { state: current, events };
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
    case "ifThen": {
      const branch = evaluateCondition(state, effect.condition) ? effect.then : effect.else;
      return branch ? resolveEffect(state, branch) : { state, events: [] };
    }
  }
}
