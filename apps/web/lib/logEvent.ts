import type { GameEvent, InstanceId, Side } from "@netrunner/engine";

/** The AI's answer to a choice. The engine reports no event naming the option picked, so the store adds this to the log (`aiChoiceEvent`). */
export interface ChoseEvent {
  kind: "chose";
  side: Side;
  label: string;
  cardId?: InstanceId;
}

/** What one log line is about: an engine event, or the AI's answer to a choice. */
export type LogEvent = GameEvent | ChoseEvent;
