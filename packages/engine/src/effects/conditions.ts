import { getCard } from "@netrunner/data";
import { canPayRunnerCredits } from "../actions/costs.js";
import type { Counters } from "../state/card.js";
import type { GameState } from "../state/game.js";
import { isInstalledZone } from "../state/zones.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import type { Condition } from "./types.js";

/** Context a handful of self-referential effects need — the source card, when resolving from one (subroutines, activated/triggered abilities on an installed card). */
export interface EffectContext {
  selfId?: InstanceId;
  /** The subject of the event a trigger fired on (e.g. the card that was just installed) — set only when resolving a TriggeredAbility.effect. */
  eventCardId?: InstanceId;
  /** The server a trigger's event happened in/against, if it carried one (e.g. "scored" now carries the agenda's source server) — e.g. Malapert Data Vault: "whenever you score an agenda from the root of THIS SERVER". */
  eventServerId?: ServerId;
  /** A numeric amount carried by the triggering event, if any (e.g. "run-complete"'s accessCount) — e.g. Zahya Sadeghi: "gain 1 credit for each time you accessed a card during that run". */
  eventAccessCount?: number;
  /**
   * Set only by `resolveUnbrokenSubroutines` (phases/run.ts) when resolving
   * one subroutine's effect. Lets the `choice` effect distinguish "this
   * choice paused mid-subroutine-resolution" (needs `applyResolvePrompt` to
   * transition the run onward once answered) from "this choice came from
   * an unrelated trigger that merely happens to fire while the same ice is
   * being encountered" (e.g. Funhouse's own "when encountered" trigger) —
   * checking only whether the prompt's source equals the current ice isn't
   * enough, since both cases can have that be true.
   */
  midSubroutineResolution?: boolean;
  /**
   * The source card's counters as they were the last time it was installed.
   * A card loses its counters when it leaves play (state/zones.ts's
   * `moveCard`), but one that trashes itself as a cost still counts them
   * for its effect — Fermenter's "trash: gain 2 credits for each hosted
   * virus counter", Clearinghouse's damage.
   */
  lastKnownCounters?: Counters;
  /**
   * Overrides `selfServerEqualsEventServer`'s live lookup of the source
   * card's server with this fixed value — set only when resolving a
   * `persistsIfTrashed` trigger (effects/triggers.ts), since by then the
   * card has been trashed and is no longer installed anywhere to look up.
   * See `RunState.persistentTriggers`.
   */
  frozenSelfServerId?: ServerId;
}

/** The source card's counters: live while it's installed, otherwise as they were when it left play (see EffectContext.lastKnownCounters). */
export function selfCounters(state: GameState, context: EffectContext): Counters | null {
  if (!context.selfId) return null;
  const card = state.cards[context.selfId];
  if (!card) return null;
  if (!isInstalledZone(card.zone) && context.lastKnownCounters) return context.lastKnownCounters;
  return card.counters;
}

/** The central servers the Runner hasn't run yet this turn, in HQ, R&D, Archives order. */
export function centralsNotRunThisTurn(state: GameState): ServerId[] {
  const ran = new Set(state.runner.ranServersThisTurn);
  return (["hq", "rd", "archives"] as ServerId[]).filter((s) => !ran.has(s));
}

export function evaluateCondition(state: GameState, condition: Condition, context: EffectContext = {}): boolean {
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
    case "madeSuccessfulRunThisTurn":
      return state.runner.madeSuccessfulRunThisTurn;
    case "madeSuccessfulRunLastTurn":
      return state.runner.madeSuccessfulRunLastTurn;
    case "selfVirusCounterAtLeast": {
      const virus = (context.selfId ? state.cards[context.selfId]?.counters.virus : 0) ?? 0;
      return virus >= condition.amount;
    }
    case "selfCreditCounterAtMost": {
      const credit = (context.selfId ? state.cards[context.selfId]?.counters.credit : 0) ?? 0;
      return credit <= condition.amount;
    }
    case "selfAdvancementCounterAtLeast": {
      const advancement = (context.selfId ? state.cards[context.selfId]?.counters.advancement : 0) ?? 0;
      return advancement >= condition.amount;
    }
    case "selfProtectingRemote": {
      if (!context.selfId) return false;
      return Object.entries(state.corp.servers).some(([serverId, server]) => serverId.startsWith("remote-") && server.ice.includes(context.selfId!));
    }
    case "selfServerIsRunTarget": {
      if (!context.selfId || !state.run) return false;
      return Object.entries(state.corp.servers).some(
        ([serverId, server]) => serverId === state.run!.attackedServer && (server.ice.includes(context.selfId!) || server.root.includes(context.selfId!))
      );
    }
    case "selfServerEqualsEventServer": {
      if (context.frozenSelfServerId) return context.frozenSelfServerId === context.eventServerId;
      if (!context.selfId || !context.eventServerId) return false;
      return Object.entries(state.corp.servers).some(
        ([serverId, server]) => serverId === context.eventServerId && (server.ice.includes(context.selfId!) || server.root.includes(context.selfId!))
      );
    }
    case "selfUsedBreakAbilityThisTurn":
      return context.selfId ? state.cards[context.selfId]?.flags.usedBreakAbilityThisTurn === true : false;
    case "eventAccessCountAtLeast":
      return (context.eventAccessCount ?? 0) >= condition.amount;
    case "installedIceAtLeast":
      return Object.values(state.corp.servers).reduce((count, server) => count + server.ice.length, 0) >= condition.amount;
    case "centralServerNotRunThisTurn":
      return centralsNotRunThisTurn(state).length > 0;
    case "selfFitsInMemory": {
      // Like installRules.ts's `hasMemoryFor`, which imports this file.
      const card = context.selfId ? state.cards[context.selfId] : undefined;
      if (!card) return false;
      const def = getCard(card.code);
      if (def.typeCode !== "program") return true;
      return (def.memoryCost ?? 0) <= state.runner.memoryUnits.available - state.runner.memoryUnits.used;
    }
    case "runnerCanPayCredits":
      return canPayRunnerCredits(state, condition.amount);
    case "corpCreditsAtLeast":
      return state.corp.credits >= condition.amount;
    case "hqCardsAtLeast":
      return state.corp.hq.length >= condition.amount;
    case "not":
      return !evaluateCondition(state, condition.condition, context);
    case "all":
      return condition.conditions.every((c) => evaluateCondition(state, c, context));
  }
}
