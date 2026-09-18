import type { Effect } from "../effects/types.js";
import type { InstanceId, ServerId } from "./ids.js";
import type { Side } from "./side.js";

/**
 * Named phases, transcribed from CR §11.4 (Timing Structure of a Run):
 * Initiation -> Approach Ice -> Encounter Ice -> Movement -> Success
 * -> Run Ends. "initiation" is transient — `startRun` resolves it in the
 * same call that creates the RunState, per spec §6.4. "approach-server" is
 * the end of Movement once no ice is left: the Corp's last chance to rez
 * cards in the server's root before the Runner approaches the server and
 * "whenever the Runner approaches this server" triggers fire.
 */
export type RunPhase = "initiation" | "approach-ice" | "encounter-ice" | "movement" | "approach-server" | "success" | "run-ends";

export interface RunState {
  attackedServer: ServerId;
  phase: RunPhase;
  /** Index into the attacked server's `ice` array (spec §5.1: innermost-first). -1 once there's no ice left to approach — the Runner is approaching the server itself. */
  approachIndex: number;
  successful: boolean;
  /** Ice instance id -> indices (into that ice's printed subroutine list) broken so far. */
  brokenSubroutines: Record<InstanceId, number[]>;
  /** Icebreaker instance id -> temporary +strength for the CURRENT encounter only (CR §9.5.7b: pump abilities imply "for the remainder of the current encounter"). Cleared on every encounter-ice entry. */
  strengthBoosts: Record<InstanceId, number>;
  /** Extra cards to access at breach time (spec §6.5), set by a run event's `accessBonus`. A card's own `accessBonus` (Docklands Pass) is added at the breach. */
  accessCountModifier: number;
  /** Added to the rez cost of each piece of ice during this run (spec §6.4) — e.g. Tread Lightly's +3. */
  rezCostModifier: number;
  /** CR §11.4.1b "fills their bad publicity fund" — tracked but not yet spendable; see docs/RULES_QUESTIONS.md. */
  badPublicityFund: number;
  /**
   * Credits the Runner can spend only on costs during this run — Overclock:
   * "You can spend hosted credits during that run." Costs spend these before
   * the credit pool (actions/costs.ts's `payRunnerCredits`). They aren't in
   * `runner.credits`, so conditions and "lose credits" never see them, and
   * whatever is left goes away with the run.
   */
  runCredits: number;
  breach: BreachState | null;
  /**
   * A one-shot effect to resolve the moment this run becomes successful,
   * BEFORE the breach starts (CR §11.4 Success: "if successful" abilities
   * resolve before the breach itself) — e.g. Jailbreak/Conduit's "if
   * successful, access N additional cards" (which needs to land before
   * `startBreach` computes the access count) or Red Team's "take 3
   * credits". Set by whichever effect started this run (see
   * effects/resolve.ts's `runEffect`); cleared right after it resolves.
   */
  onSuccessEffect: Effect | null;
  /** The `selfId` context `onSuccessEffect` should resolve with (e.g. Red Team's own instance, for "take 3 credits from this resource") — effects are static data and can't close over it themselves. */
  onSuccessSelfId: InstanceId | null;
  /** True once any agenda has been stolen during this run — surfaced on the `run-complete` event (AMAZE Amusements: "if the Runner stole any agendas during that run"). Tracked on the run itself, not the card, since AMAZE Amusements' own "Persistent" text needs this to survive the card being trashed mid-access — see docs/RULES_QUESTIONS.md for the simplification actually implemented. */
  stoleAgendaDuringRun: boolean;
  /** How many cards have been accessed so far this run — surfaced on the `run-complete` event. Zahya Sadeghi: "gain 1 credit for each time you accessed a card during that run". */
  accessCount: number;
  /** Ansel 1.0: "The Runner cannot steal or trash Corp cards for the remainder of this run." Checked by the breach's steal and pay-to-trash logic. */
  cannotStealOrTrashThisRun: boolean;
  /** Set while a subroutine's prompt is waiting to be answered: the index of the next subroutine on the encountered ice, so resolution picks up there afterward (phases/run.ts's `resumeSubroutines`). */
  subroutineResumeIndex: number | null;
  /** "Persistent" triggers (CR keyword) recorded when their source card is trashed while being accessed this run (phases/breach.ts) — see `TriggeredAbility.persistsIfTrashed`. Carried onto the eventual triggering event so it still fires despite the card no longer being active. */
  persistentTriggers: PersistentTriggerRecord[];
}

/** One `persistsIfTrashed` triggered ability snapshotted at the moment its source card was trashed mid-access — see `RunState.persistentTriggers`. */
export interface PersistentTriggerRecord {
  cardId: InstanceId;
  owner: Side;
  /** Index into the card script's `triggers`. */
  triggerIndex: number;
  /** The server the card was being accessed from when trashed — stands in for its (now nonexistent) install location for conditions like `selfServerEqualsEventServer`. */
  serverId: ServerId;
}

/**
 * Breach/access sub-state (CR §11.5/§11.6). `rootQueue` holds root-of-server
 * candidates (unlimited, spec §6.5); `deckAccessesRemaining` counts the
 * separate "top of R&D" / "random from HQ" portion, default 1. Archives
 * flattens both piles into `rootQueue` up front (after turning facedown
 * cards faceup) since all of them are always candidates there.
 */
export interface BreachState {
  serverId: ServerId;
  rootQueue: InstanceId[];
  deckAccessesRemaining: number;
  /** R&D/HQ cards already accessed in this breach, so each further access reaches a different card (the next one down in R&D, another random one in HQ). */
  accessedFromDeck: InstanceId[];
}
