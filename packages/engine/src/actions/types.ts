import type { GameEvent } from "./events.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import type { GameState } from "../state/game.js";

/**
 * Where the Corp installs a card (CR §8.5.2a-d). Ignored for Runner installs
 * — Runner cards go straight to the matching rig row, no destination choice.
 */
export type InstallDestination = { serverId: ServerId } | { newRemote: true };

export type Action =
  | { type: "click-credit" }
  | { type: "click-draw" }
  /** `hostTarget` is required for Trojan programs (CR: "install only on a piece of ice") — ignored for every other installable card. */
  | { type: "click-install"; cardId: InstanceId; destination?: InstallDestination; hostTarget?: InstanceId }
  | { type: "use-ability"; cardId: InstanceId; abilityIndex: number }
  | { type: "click-advance"; cardId: InstanceId }
  | { type: "click-trash-resource"; targetId: InstanceId }
  | { type: "click-remove-tag" }
  | { type: "click-purge" }
  | { type: "play"; cardId: InstanceId }
  | { type: "rez"; cardId: InstanceId }
  | { type: "score"; cardId: InstanceId }
  | { type: "run"; serverId: ServerId }
  | { type: "no-rez" }
  /** Closes the paid-ability window after the Corp's last click (CR §5.6.2a), ending its action phase. Offered only while that window is open. */
  | { type: "pass" }
  /** `subroutineIndices` picks which subroutines on the encountered ice to break, when the ability can't break all the eligible ones; omitted, it breaks the first eligible ones. */
  | { type: "break-subroutines"; breakerId: InstanceId; abilityIndex: number; subroutineIndices?: number[] }
  | { type: "pump-strength"; breakerId: InstanceId; abilityIndex: number }
  | { type: "continue-encounter" }
  | { type: "jack-out" }
  | { type: "continue-movement" }
  | { type: "resolve-prompt"; optionId: string | null };

export interface RuleViolation {
  message: string;
}

export type { GameEvent, GameEventKind } from "./events.js";

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
  error?: RuleViolation;
}
