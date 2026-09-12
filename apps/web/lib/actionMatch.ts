import type { Action, InstanceId } from "@netrunner/engine";

/** Which card instance (if any) an Action is "about", for building the per-card contextual menu (spec §10.3). */
export function actionCardId(action: Action): InstanceId | null {
  switch (action.type) {
    case "click-install":
    case "use-ability":
    case "click-advance":
    case "play":
    case "rez":
    case "score":
      return action.cardId;
    case "click-trash-resource":
      return action.targetId;
    case "break-subroutines":
    case "pump-strength":
      return action.breakerId;
    default:
      return null;
  }
}

export function actionsForCard(actions: readonly Action[], cardId: InstanceId): Action[] {
  return actions.filter((a) => actionCardId(a) === cardId);
}

/** Actions with no associated card — always-available basic actions plus run/prompt/run-phase controls. */
export function globalActions(actions: readonly Action[]): Action[] {
  return actions.filter((a) => actionCardId(a) === null && a.type !== "run" && a.type !== "resolve-prompt");
}

export function runActions(actions: readonly Action[]): Extract<Action, { type: "run" }>[] {
  return actions.filter((a): a is Extract<Action, { type: "run" }> => a.type === "run");
}

export function promptActions(actions: readonly Action[]): Extract<Action, { type: "resolve-prompt" }>[] {
  return actions.filter((a): a is Extract<Action, { type: "resolve-prompt" }> => a.type === "resolve-prompt");
}

/**
 * Every card instance with at least one legal action right now — a "you can
 * act on this" highlight, distinct from selection or the AI-touch pulse.
 * Reused for both the brief's "legal/playable hand cards get a subtle
 * highlight" and "highlight installed icebreakers capable of interacting
 * with [the current ice]": `legalActions` already reflects exactly what's
 * legal given the current game state, so this same computation naturally
 * lights up hand cards during a normal turn and breakers during an
 * encounter, with no special-casing.
 */
export function legalCardIds(actions: readonly Action[]): Set<InstanceId> {
  const ids = new Set<InstanceId>();
  for (const action of actions) {
    const id = actionCardId(action);
    if (id !== null) ids.add(id);
  }
  return ids;
}
