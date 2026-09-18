import type { GameEvent } from "../actions/types.js";
import { startRun } from "../phases/startRun.js";
import type { GameState } from "../state/game.js";
import type { ServerId } from "../state/ids.js";
import { centralsNotRunThisTurn, type EffectContext } from "./conditions.js";
import { resolveEffect } from "./resolve.js";
import type { Effect } from "./types.js";

/** Ends the run immediately from any phase (spec §6.4) — an interrupt, not a return value. */
export function endRun(state: GameState, successful: boolean): { state: GameState; events: GameEvent[] } {
  if (!state.run) return { state, events: [] };
  const next: GameState = { ...state, run: { ...state.run, phase: "run-ends", successful } };
  return { state: next, events: [{ kind: "run-ends", successful }] };
}

type Handled = Extract<Effect, { kind: "runEffect" | "endTheRun" | "jackOut" | "preventStealAndTrashForRun" }>;

/** Starting and ending runs from effects. */
export function resolveRunEffect(state: GameState, effect: Handled, context: EffectContext): { state: GameState; events: GameEvent[] } {
  switch (effect.kind) {
    case "runEffect": {
      let targets: ServerId[];
      if (typeof effect.servers === "object") {
        targets = [effect.servers.fixed];
      } else if (effect.servers === "any") {
        targets = Object.keys(state.corp.servers) as ServerId[];
      } else if (effect.servers === "hqOrRd") {
        targets = ["hq", "rd"];
      } else {
        targets = centralsNotRunThisTurn(state);
      }
      if (targets.length === 0) return { state, events: [] };
      const resolvedAccessBonus =
        effect.accessBonus === "selfVirusCounters" ? (context.selfId ? (state.cards[context.selfId]?.counters.virus ?? 0) : 0) : effect.accessBonus;
      if (targets.length === 1) {
        return startRun(state, targets[0]!, {
          accessBonus: resolvedAccessBonus,
          onSuccess: effect.onSuccess,
          onSuccessSelfId: context.selfId,
          rezCostModifier: effect.rezCostModifier,
          runCredits: effect.runCredits,
        });
      }
      const options = targets.map((serverId) => ({
        id: serverId,
        label: `Run ${serverId}`,
        effect: {
          kind: "runEffect" as const,
          servers: { fixed: serverId },
          ...(resolvedAccessBonus !== undefined ? { accessBonus: resolvedAccessBonus } : {}),
          ...(effect.onSuccess !== undefined ? { onSuccess: effect.onSuccess } : {}),
          ...(effect.rezCostModifier !== undefined ? { rezCostModifier: effect.rezCostModifier } : {}),
          ...(effect.runCredits !== undefined ? { runCredits: effect.runCredits } : {}),
        },
      }));
      return resolveEffect(state, { kind: "choice", side: "runner", options, text: "Choose a server to run" }, context);
    }
    case "endTheRun":
      return endRun(state, false);
    case "jackOut": {
      const ended = endRun(state, false);
      return { state: ended.state, events: [{ kind: "jacked-out" }, ...ended.events] };
    }
    case "preventStealAndTrashForRun": {
      if (!state.run) return { state, events: [] };
      return { state: { ...state, run: { ...state.run, cannotStealOrTrashThisRun: true } }, events: [] };
    }
  }
}
