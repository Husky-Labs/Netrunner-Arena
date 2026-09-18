import type { CardCode } from "@netrunner/data";
import type { InstanceId, ServerId } from "../state/ids.js";
import type { PersistentTriggerRecord } from "../state/run.js";
import type { Side } from "../state/side.js";

/**
 * What happened, as `apply` reports it. Triggers listen for these by `kind`
 * (`TriggeredAbility.window`), the web app writes the log from them
 * (`describeEvent` in apps/web/lib/eventText.ts) and plays run results from them.
 * Adding a kind here makes every `switch` over events that misses it a lint
 * error.
 */
export type GameEvent =
  // Turns and basic actions
  | { kind: "turn-begins"; side: Side; turnNumber: number }
  | { kind: "clicked-credit"; side: Side }
  | { kind: "clicked-draw"; side: Side }
  | { kind: "corp-drew"; cardId: InstanceId }
  | { kind: "runner-drew"; cardId: InstanceId }
  | { kind: "corp-decked-out" }
  | { kind: "discard-required"; side: Side; excess: number }
  | { kind: "discarded"; side: Side; cardId: InstanceId }
  | { kind: "corp-discard-ends" }
  | { kind: "hand-kept"; side: Side }
  | { kind: "mulligan-taken"; side: Side }
  | { kind: "played"; side: Side; cardId: InstanceId }
  | { kind: "installed"; side: Side; cardId: InstanceId; serverId?: ServerId }
  | { kind: "rezzed"; cardId: InstanceId }
  /** `code` only when the ice was rezzed, so it's known to both players. */
  | { kind: "derezzed"; cardId: InstanceId; sourceId?: InstanceId | undefined; code?: CardCode }
  | { kind: "advanced"; cardId: InstanceId; previousAdvancementCount: number }
  | { kind: "scored"; cardId: InstanceId; agendaPoints: number | undefined; serverId: ServerId | null }
  | { kind: "scoring-locked" }
  | { kind: "purged" }
  | { kind: "used-ability"; cardId: InstanceId; abilityIndex: number }
  // Resources and tokens
  | { kind: "gained-credits"; side: Side; amount: number }
  | { kind: "lost-credits"; side: Side; amount: number }
  | { kind: "paid-credits"; side: "runner"; amount: number }
  | { kind: "gained-clicks"; side: Side; amount: number }
  | { kind: "lost-clicks"; side: Side; amount: number }
  | { kind: "credits-loaded"; cardId: InstanceId; amount: number }
  | { kind: "credits-taken"; cardId: InstanceId; side: Side; amount: number }
  | { kind: "virus-counter-added"; cardId: InstanceId; amount: number }
  | { kind: "tagged"; amount: number }
  | { kind: "tag-removed"; amount?: number }
  | { kind: "max-hand-size-modified"; side: Side; amount: number; sourceId: InstanceId | undefined }
  | { kind: "max-mu-modified"; amount: number; sourceId: InstanceId | undefined }
  // Cards moving
  /** `by` is who trashed it, `side` whose card it was. `unique`: trashed because another copy became active. */
  | { kind: "trashed"; side: Side; cardId: InstanceId; by: Side; whileAccessing?: true; unique?: true }
  | { kind: "added-to-grip"; cardId: InstanceId }
  | { kind: "moved-to-hq"; cardId: InstanceId }
  | { kind: "moved-to-rd"; cardId: InstanceId }
  | { kind: "revealed"; cardId: InstanceId; code: CardCode }
  | { kind: "rd-shuffled" }
  | { kind: "ice-swapped"; cardIds: [InstanceId, InstanceId] }
  // Damage
  | { kind: "damage"; damageType: "net" | "meat"; amount: number; cardIds: InstanceId[]; sourceId?: InstanceId; sourceCode?: CardCode }
  /** One per card a damage effect trashes, before the `damage` event that lists them all. */
  | { kind: "damage-trashed"; cardId: InstanceId }
  | { kind: "flatlined"; cause: "damage" }
  // Runs
  | { kind: "run-initiated"; serverId: ServerId }
  /** The Runner encounters rezzed ice, after the Corp's chance to rez it. */
  | { kind: "encountered"; iceId: InstanceId }
  | { kind: "declined-rez"; iceId?: InstanceId }
  | { kind: "subroutine-resolved"; iceId: InstanceId; index: number }
  | { kind: "subroutines-broken"; iceId: InstanceId; breakerId: InstanceId; indices: number[] }
  | { kind: "strength-pumped"; targetId: InstanceId; breakerId: InstanceId; amount: number }
  | { kind: "passed-ice"; iceId?: InstanceId }
  | { kind: "approached-server"; serverId: ServerId }
  | { kind: "jacked-out" }
  | { kind: "breach-begins"; serverId: ServerId }
  | { kind: "archives-revealed" }
  | { kind: "accessed"; cardId: InstanceId; code: CardCode; serverId?: ServerId }
  | { kind: "stolen"; cardId: InstanceId; agendaPoints: number | undefined }
  | { kind: "steal-prevented"; cardId: InstanceId; code: CardCode | undefined }
  | { kind: "breach-complete"; serverId: ServerId }
  | { kind: "run-ends"; successful: boolean }
  /** After `run-ends`, with how the run went. Carries the run's persistent triggers (AMAZE Amusements) past the card being trashed. */
  | {
      kind: "run-complete";
      successful: boolean;
      serverId: ServerId;
      stoleAgenda: boolean;
      accessCount: number;
      persistentTriggers: readonly PersistentTriggerRecord[];
    };

/** The name of a kind of event — what a `TriggeredAbility` listens for. */
export type GameEventKind = GameEvent["kind"];

/** A field of an event by name, whatever its kind — for code that reads a field many kinds share (a trigger's `matchEvent`, the card an event is about). */
export function eventField(event: { kind: string }, key: string): unknown {
  return (event as Readonly<Record<string, unknown>>)[key];
}
