import type { CardCode } from "@netrunner/data";

/**
 * Effects are data, not closures (spec §7.2) — the engine interprets them.
 * Only `endTheRun` exists in M4; the rest of the effect vocabulary
 * (damage, credits, traces, composite effects...) arrives with M5 as real
 * card scripts need them. Extend this union there, not speculatively now.
 */
export type Effect = { kind: "endTheRun" };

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
 * One file per card, registered by code (spec §7.1). M4 only needs enough
 * shape to drive the run/encounter machine for a couple of real cards
 * (Palisade, Ping, Cleaver) — the full 77-card pass with statics, triggers,
 * and activated abilities is M5. `strength`/`subroutines`/breaker fields
 * here are the subset of CardScript needed for that; extend, don't rewrite,
 * when M5 adds the rest (statics/triggers/onInstall from spec §7.1).
 */
export interface CardScript {
  code: CardCode;
  /** Ice only, in printed order (spec §7.1). */
  subroutines?: readonly Subroutine[];
  /** Icebreakers only. */
  breakAbilities?: readonly BreakAbility[];
  pumpAbilities?: readonly PumpAbility[];
}
