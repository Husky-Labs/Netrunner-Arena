import type { CardCode } from "@netrunner/data";
import type { InstanceId, ServerId } from "./ids.js";
import type { Side } from "./side.js";

export interface Counters {
  advancement: number;
  credit: number;
  virus: number;
  power: number;
  agenda: number;
}

export function emptyCounters(): Counters {
  return { advancement: 0, credit: 0, virus: 0, power: 0, agenda: 0 };
}

/**
 * Where a card instance lives. This is the single source of truth for zone
 * membership — `GameState.cards[id].zone` must always agree with whichever
 * zone array (in CorpState/RunnerState/Server) actually lists that id. See
 * the property test "every InstanceId in exactly one zone" (spec §12.4).
 */
export type ZoneRef =
  | { kind: "hq" }
  | { kind: "rd" }
  | { kind: "archives"; faceup: boolean }
  | { kind: "corp-score" }
  | { kind: "server-ice"; serverId: ServerId }
  | { kind: "server-root"; serverId: ServerId }
  | { kind: "stack" }
  | { kind: "grip" }
  | { kind: "heap" }
  | { kind: "runner-score" }
  | { kind: "rig-program" }
  | { kind: "rig-hardware" }
  | { kind: "rig-resource" }
  | { kind: "set-aside"; side: "corp" | "runner" }
  | { kind: "identity"; side: "corp" | "runner" };

export interface CardInstance {
  id: InstanceId;
  code: CardCode;
  zone: ZoneRef;
  facedown: boolean;
  rezzed: boolean;
  counters: Counters;
  hostedOn: InstanceId | null;
  /** Ids of cards hosted on this one (spec §5.2 — Botulus/Tranquilizer-style hosting). */
  hosted: InstanceId[];
  flags: TurnFlags;
}

/**
 * A card's once-per-turn bookkeeping. Every card's flags are cleared at the
 * start of each turn (phases/turn.ts) and when it leaves play (state/zones.ts),
 * so nothing here can last longer than a turn.
 */
export interface TurnFlags {
  /** Installed this turn — Ansel 1.0 and others that can't target such a card. */
  installedThisTurn?: true;
  /** Spent its `providesInstallDiscount`. */
  usedInstallDiscountThisTurn?: true;
  /** Used a break ability — Mayfly is trashed when that run ends. */
  usedBreakAbilityThisTurn?: true;
  /** Spent its `accessBonus`. */
  usedAccessBonusThisTurn?: true;
  /** Spent its `trashWhileAccessing` ability. */
  usedTrashWhileAccessingThisTurn?: true;
  /** Indices into its script's `triggers` whose `once: "turn"` use is spent. */
  usedTriggers?: readonly number[];
  /** Indices into its script's `abilities` whose `once: "turn"` use is spent. */
  usedAbilities?: readonly number[];
}

/** Which side owns a zone — every ZoneRef kind belongs to exactly one side (identity/set-aside carry it explicitly). */
export function ownerOfZone(zone: ZoneRef): Side {
  switch (zone.kind) {
    case "hq":
    case "rd":
    case "archives":
    case "corp-score":
    case "server-ice":
    case "server-root":
      return "corp";
    case "stack":
    case "grip":
    case "heap":
    case "runner-score":
    case "rig-program":
    case "rig-hardware":
    case "rig-resource":
      return "runner";
    case "set-aside":
    case "identity":
      return zone.side;
  }
}

export function newCardInstance(id: InstanceId, code: CardCode, zone: ZoneRef): CardInstance {
  return {
    id,
    code,
    zone,
    facedown: false,
    rezzed: false,
    counters: emptyCounters(),
    hostedOn: null,
    hosted: [],
    flags: {},
  };
}
