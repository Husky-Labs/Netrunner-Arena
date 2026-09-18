import { getCard } from "@netrunner/data";
import { gainCredits, payRunnerCredits, runnerSpendableCredits } from "../actions/costs.js";
import type { GameEvent } from "../actions/types.js";
import type { GameState } from "../state/game.js";
import { updateCard } from "../state/zones.js";
import { selfCounters, type EffectContext } from "./conditions.js";
import type { Effect } from "./types.js";

type Handled = Extract<
  Effect,
  {
    kind:
      | "gainCredits"
      | "loseCredits"
      | "payRunnerCredits"
      | "gainCreditsPerSelfVirusCounter"
      | "gainCreditsEqualToEventAccessCount"
      | "loadCreditsToSelf"
      | "takeCreditsFromSelf"
      | "takeAllCreditsFromSelf"
      | "gainClicks"
      | "loseClicks"
      | "giveTag"
      | "removeTag"
      | "addVirusCounterToSelf"
      | "addVirusCounterToEventCard"
      | "modifyMaxHandSize"
      | "modifyMaxMemoryUnits"
      | "lockScoringThisTurn";
  }
>;

/** Credits, clicks, tags, counters, and limits like hand size and memory. */
export function resolveEconomyEffect(state: GameState, effect: Handled, context: EffectContext): { state: GameState; events: GameEvent[] } {
  switch (effect.kind) {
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
    case "payRunnerCredits": {
      // Offered only when affordable; like losing credits, never goes negative if that changed since.
      const amount = Math.min(effect.amount, runnerSpendableCredits(state));
      return {
        state: payRunnerCredits(state, amount),
        events: [{ kind: "paid-credits", side: "runner", amount }],
      };
    }
    case "gainCreditsPerSelfVirusCounter": {
      if (!context.selfId) return { state, events: [] };
      const virus = selfCounters(state, context)?.virus ?? 0;
      const amount = virus * effect.perCounter;
      return {
        state: gainCredits(state, effect.side, amount),
        events: [{ kind: "gained-credits", side: effect.side, amount }],
      };
    }
    case "gainCreditsEqualToEventAccessCount": {
      const amount = context.eventAccessCount ?? 0;
      return { state: gainCredits(state, effect.side, amount), events: [{ kind: "gained-credits", side: effect.side, amount }] };
    }
    case "loadCreditsToSelf": {
      if (!context.selfId) return { state, events: [] };
      const next = updateCard(state, context.selfId, (c) => ({ ...c, counters: { ...c.counters, credit: c.counters.credit + effect.amount } }));
      return { state: next, events: [{ kind: "credits-loaded", cardId: context.selfId, amount: effect.amount }] };
    }
    case "takeCreditsFromSelf": {
      if (!context.selfId) return { state, events: [] };
      const card = state.cards[context.selfId];
      if (!card) return { state, events: [] };
      const amount = Math.min(effect.amount, card.counters.credit);
      let next = updateCard(state, context.selfId, (c) => ({ ...c, counters: { ...c.counters, credit: c.counters.credit - amount } }));
      next = gainCredits(next, effect.side, amount);
      return { state: next, events: [{ kind: "credits-taken", cardId: context.selfId, side: effect.side, amount }] };
    }
    case "takeAllCreditsFromSelf": {
      if (!context.selfId) return { state, events: [] };
      const card = state.cards[context.selfId];
      if (!card) return { state, events: [] };
      const amount = card.counters.credit;
      let next = updateCard(state, context.selfId, (c) => ({ ...c, counters: { ...c.counters, credit: 0 } }));
      next = gainCredits(next, effect.side, amount);
      return { state: next, events: [{ kind: "credits-taken", cardId: context.selfId, side: effect.side, amount }] };
    }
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
    case "addVirusCounterToSelf": {
      if (!context.selfId) return { state, events: [] };
      const next = updateCard(state, context.selfId, (c) => ({
        ...c,
        counters: { ...c.counters, virus: c.counters.virus + effect.amount },
      }));
      return { state: next, events: [{ kind: "virus-counter-added", cardId: context.selfId, amount: effect.amount }] };
    }
    case "addVirusCounterToEventCard": {
      const targetId = context.eventCardId;
      if (!targetId) return { state, events: [] };
      const target = state.cards[targetId];
      if (!target || !getCard(target.code).subtypes.includes("Virus")) return { state, events: [] };
      const next = updateCard(state, targetId, (c) => ({ ...c, counters: { ...c.counters, virus: c.counters.virus + effect.amount } }));
      return { state: next, events: [{ kind: "virus-counter-added", cardId: targetId, amount: effect.amount }] };
    }
    case "modifyMaxHandSize": {
      const next: GameState =
        effect.side === "corp"
          ? { ...state, corp: { ...state.corp, handSizeModifier: state.corp.handSizeModifier + effect.amount } }
          : { ...state, runner: { ...state.runner, handSizeModifier: state.runner.handSizeModifier + effect.amount } };
      return { state: next, events: [{ kind: "max-hand-size-modified", side: effect.side, amount: effect.amount, sourceId: context.selfId }] };
    }
    case "modifyMaxMemoryUnits": {
      const next: GameState = {
        ...state,
        runner: { ...state.runner, memoryUnits: { ...state.runner.memoryUnits, available: state.runner.memoryUnits.available + effect.amount } },
      };
      return { state: next, events: [{ kind: "max-mu-modified", amount: effect.amount, sourceId: context.selfId }] };
    }
    case "lockScoringThisTurn":
      return { state: { ...state, corp: { ...state.corp, cannotScoreThisTurn: true } }, events: [{ kind: "scoring-locked" }] };
  }
}
