import type { CardCode } from "@netrunner/data";
import type { GameEventKind } from "../actions/events.js";
import type { Condition, Effect } from "../effects/types.js";
import type { Side } from "../state/side.js";

export type { Condition, Effect };

export interface Subroutine {
  text: string;
  effect: Effect;
}

export interface BreakAbility {
  /** Credits (normal icebreakers), the source card's own hosted virus counters (e.g. Botulus), or clicks (Bioroid ice breaking its own subroutines — e.g. Ansel 1.0, Brân 1.0). */
  cost: { credits: number } | { virusCounters: number } | { clicks: number };
  /** Subtypes this ability's subroutines-broken must belong to; undefined = any. */
  subtypeFilter?: readonly string[];
  /** How many unbroken (matching) subroutines one use of this ability breaks. */
  maxSubs: number;
  /** A conditional discount on this ability's own credit cost (e.g. Marjanah: "costs 1 less if you made a successful run this turn"). Ignored for a virusCounters cost. */
  costDiscount?: { condition: Condition; amount: number };
  /**
   * Trojan-hosted break abilities (e.g. Botulus) skip the normal strength
   * >= ice-strength gate entirely and only apply while hosted on the ice
   * currently being encountered — they aren't "Interface ->" icebreakers.
   */
  requiresHostedOnCurrentIce?: boolean;
  /**
   * A Bioroid ice's own "Lose [click]: break 1 subroutine on this ice"
   * ability (CR: "only the Runner can use this ability") — the "breaker"
   * IS the ice itself (an installed `server-ice` card, not a Runner rig
   * program), and it skips the normal strength gate; it's only usable
   * while this exact ice is the one currently being encountered.
   */
  selfBreak?: boolean;
}

export interface PumpAbility {
  cost: { credits: number } | { virusCounters: number };
  /** Can be negative (e.g. Leech reducing the encountered ice's strength). */
  strengthBoost: number;
  /** Added to `strengthBoost` per currently-installed icebreaker (including self) — e.g. Unity: "+X strength, X = number of installed icebreakers". */
  strengthBoostPerInstalledIcebreaker?: number;
  /** Which instance the strengthBoost applies to — the breaker itself (default) or the ice currently being encountered. */
  target?: "self" | "encounteredIce";
  /** Same "no strength gate, must be hosted on the current ice" carve-out as BreakAbility — Leech isn't an icebreaker. */
  requiresHostedOnCurrentIce?: boolean;
}

/**
 * A player-activatable paid ability on an installed card (spec §7.1
 * `abilities`), usable during the owner's action phase — e.g. Fermenter's
 * "click, trash: Gain 2 credits for each hosted virus counter." `once:
 * "turn"` reuses the same per-turn flag mechanism as TriggeredAbility.
 */
export interface ActivatedAbility {
  /** `removeSelfFromGame` (CR's "remove from the game" — e.g. Spin Doctor) is distinct from `trashSelf`: it goes to a `set-aside` zone, never Archives/heap, and is never accessible again. */
  cost: { clicks?: number; credits?: number; trashSelf?: boolean; removeSelfFromGame?: boolean };
  effect: Effect;
  once?: "turn";
  /** What the ability does, for its button — e.g. "Gain 2 credits per hosted virus counter". */
  text?: string;
  /**
   * The ability is only legal while `condition` holds (checked with the card as the effect's source), so it can't be
   * used for nothing — e.g. Red Team needs a central server not yet run this turn. `reason` is the player-facing
   * explanation when it doesn't.
   */
  usableWhen?: { condition: Condition; reason: string };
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
  window: GameEventKind;
  effect: Effect;
  side?: Side;
  once?: "turn";
  /** Extra event fields that must match (shallow-equal) for this to fire — e.g. `{ by: "runner" }` to distinguish "you trash a card" from "a card of yours is trashed". */
  matchEvent?: Record<string, unknown>;
  /** Checked against the state with the effect's own context; when false the trigger doesn't fire and doesn't use up `once` — e.g. Mayfly, trashed only after a run it broke subroutines in. */
  condition?: Condition;
  /**
   * "Persistent" (CR keyword — e.g. AMAZE Amusements): if the Runner trashes
   * this card while accessing it during a run on the server it's installed
   * in, this trigger still fires for the rest of that run even though the
   * card is no longer active (spec §6.6/CR §4.3.5's normal active-card rule
   * would otherwise silently drop it). Recorded at trash time on
   * `RunState.persistentTriggers` (phases/breach.ts) and carried by the
   * eventual triggering event so `effects/triggers.ts` can resolve it
   * without the usual active-card check; a `selfServerEqualsEventServer`
   * condition still sees the server the card was accessed from via
   * `EffectContext.frozenSelfServerId`.
   */
  persistsIfTrashed?: true;
}

/**
 * One file per card, registered by code (spec §7.1). Fields are added as
 * real card text needs them, not speculatively; add new ones the same way.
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
  /** Fires when the Runner accesses this card during a breach, before the trash decision (CR §11.6 step 1) — traps like Urtica Cipher. Resolves even if the card is unrezzed/facedown, since accessing reveals it regardless. */
  onAccess?: Effect;
  /** `onAccess` only fires when the card is accessed in a server's root ("while it is installed" — Urtica Cipher), not from HQ, R&D or Archives. */
  onAccessOnlyWhileInstalled?: true;
  triggers?: readonly TriggeredAbility[];
  abilities?: readonly ActivatedAbility[];
  /** A conditional discount on this card's own install cost (e.g. Carmen: "costs 2 less if you made a successful run this turn"). */
  installCostDiscount?: { condition: Condition; amount: number };
  /** Ice only: a conditional strength bonus while `condition` holds — e.g. Palisade ("+2 while protecting a remote"), Pharos ("+5 while 3+ hosted advancement counters"). Evaluated live by `effectiveStrength()`, not baked into the printed strength. */
  strengthModifier?: { condition: Condition; amount: number };
  /**
   * "You can advance this [ice/asset/...]" (CR §5.2.6f only lets agendas be
   * advanced by default) — e.g. Pharos, Clearinghouse, Urtica Cipher.
   * `canAdvance` (actions/misc.ts) checks this OR `typeCode === "agenda"`;
   * every other card is illegal to advance.
   */
  canBeAdvanced?: true;
  /** Icebreakers only: a permanent strength bonus per currently-installed icebreaker (including self) — e.g. Echelon: "+1 strength for each installed icebreaker". Evaluated live by `effectiveBreakerStrength()`. */
  breakerStrengthPerInstalledIcebreaker?: number;
  /**
   * A discount this card grants to a *different* card's install cost — e.g.
   * DZMZ Optimizer's "the first program you install each turn costs 1
   * credit less" (as opposed to `installCostDiscount`, which discounts this
   * card's *own* install cost). Runner-side only; nothing in this pool
   * needs the Corp-side equivalent yet. Consumed once per turn — tracked
   * via a flag on this card's own instance, cleared at every turn-begin
   * alongside every other "once per turn" flag (phases/turn.ts).
   */
  providesInstallDiscount?: { cardTypes?: readonly ("program" | "hardware" | "resource")[]; amount: number };
  /** Runner cards: the first time each turn the Runner breaches `server`, access `amount` more cards (Docklands Pass). */
  accessBonus?: { server: "hq" | "rd"; amount: number };
  /**
   * Runner cards: "Access, once per turn → trash `gripCost` cards from your
   * grip: trash the card you are accessing" (Carnivore). Offered beside the
   * basic trash ability when accessing a card; the Runner picks the grip
   * cards (a "grip-trash-cost" prompt).
   */
  trashWhileAccessing?: { gripCost: number };
}
