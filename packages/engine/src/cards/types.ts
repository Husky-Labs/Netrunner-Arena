import type { CardCode } from "@netrunner/data";
import type { Condition, Effect } from "../effects/types.js";
import type { Side } from "../state/side.js";

export type { Condition, Effect };

export interface Subroutine {
  text: string;
  effect: Effect;
}

export interface BreakAbility {
  cost: { credits: number };
  /** Subtypes this ability's subroutines-broken must belong to; undefined = any. */
  subtypeFilter?: readonly string[];
  /** How many unbroken (matching) subroutines one use of this ability breaks. */
  maxSubs: number;
}

export interface PumpAbility {
  cost: { credits: number };
  strengthBoost: number;
}

/**
 * A reaction to a named trigger window (spec §6.6). `window` matches a
 * `GameEvent.kind` emitted elsewhere in the engine (see actions/types.ts and
 * the various `events.push({kind: ...})` call sites) — the dispatcher in
 * effects/triggers.ts fires this whenever that event kind appears in a
 * turn's event log. `side` restricts it to only fire when the event's own
 * `side` field (if any) matches (e.g. "when YOUR turn begins"). `once:
 * "turn"` limits it to firing once per turn — tracked via a flag on the
 * card instance that's cleared at the start of every turn (spec §6.6:
 * cards subscribe by window; this is the simplest condition real SG cards
 * need beyond plain window-matching, e.g. René "Loup" Arcemont's "the first
 * time each turn").
 */
export interface TriggeredAbility {
  window: string;
  effect: Effect;
  side?: Side;
  once?: "turn";
  /** Extra event fields that must match (shallow-equal) for this to fire — e.g. `{ by: "runner" }` to distinguish "you trash a card" from "a card of yours is trashed". */
  matchEvent?: Record<string, unknown>;
}

/**
 * One file per card, registered by code (spec §7.1). Fields are added as
 * real card text needs them — this is the subset M4/M5 have needed so far,
 * not the full final shape (statics and paid activated abilities beyond
 * icebreakers aren't modeled yet; add them the same incremental way).
 */
export interface CardScript {
  code: CardCode;
  /** Ice only, in printed order. */
  subroutines?: readonly Subroutine[];
  /** Icebreakers only. */
  breakAbilities?: readonly BreakAbility[];
  pumpAbilities?: readonly PumpAbility[];
  /** Operations/events: what happens when played (CR §8.6). */
  onPlay?: Effect;
  /** Operations/events: an extra legality gate beyond cost/zone/type (e.g. "Play only if the Runner is tagged"). */
  playCondition?: Condition;
  /** Any installable type: what happens right after it's installed (CR §8.5.16f). */
  onInstall?: Effect;
  triggers?: readonly TriggeredAbility[];
}
