import { getCard } from "@netrunner/data";
import type { GameState } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import type { Side } from "../state/side.js";
import { canAfford } from "./costs.js";
import { canInstallCorp, canInstallRunner } from "./install.js";
import { canAdvance, canPurge, canRemoveTag, canTrashResource } from "./misc.js";
import { canPlay } from "./play.js";
import { canRez, canScore } from "./rezScore.js";
import type { Action } from "./types.js";

const CLICK_CREDIT_COST = { clicks: 1, credits: 0 };

function allDestinations(state: GameState): { serverId: ServerId }[] {
  return (Object.keys(state.corp.servers) as ServerId[]).map((serverId) => ({ serverId }));
}

/**
 * `legalActions` is exhaustive and authoritative (spec §3.4): anything the
 * UI can offer, and anything the AI can choose, must come from this list.
 */
export function legalActions(state: GameState, side: Side): Action[] {
  if (state.winner !== null) return [];

  if (state.pendingPrompt) {
    if (state.pendingPrompt.player !== side) return [];
    if (state.pendingPrompt.kind === "discard-to-hand-size") {
      return (state.pendingPrompt.options as InstanceId[]).map((id) => ({
        type: "resolve-prompt",
        optionId: id,
      }));
    }
    return [];
  }

  if (state.turn.activePlayer !== side) return [];

  const actions: Action[] = [];
  const isActionPhase = state.turn.phase === "corp-action" || state.turn.phase === "runner-action";

  if (isActionPhase && canAfford(state, side, CLICK_CREDIT_COST)) {
    actions.push({ type: "click-credit" });
    actions.push({ type: "click-draw" });
  }

  if (side === "corp") {
    if (isActionPhase) {
      for (const cardId of state.corp.hq) {
        const card = state.cards[cardId]!;
        const def = getCard(card.code);
        if (["agenda", "asset", "upgrade", "ice"].includes(def.typeCode)) {
          // canInstallCorp() itself enforces the per-type destination rules
          // (agenda/asset -> remote root only, CR §8.5.2b) — just enumerate
          // every candidate destination and let it filter.
          for (const dest of allDestinations(state)) {
            if (!canInstallCorp(state, cardId, dest)) {
              actions.push({ type: "click-install", cardId, destination: dest });
            }
          }
          if (!canInstallCorp(state, cardId, { newRemote: true })) {
            actions.push({ type: "click-install", cardId, destination: { newRemote: true } });
          }
        }
        if (def.typeCode === "operation" && !canPlay(state, cardId)) {
          actions.push({ type: "play", cardId });
        }
      }
      for (const server of Object.values(state.corp.servers)) {
        for (const cardId of [...server.ice, ...server.root]) {
          if (!canAdvance(state, cardId)) actions.push({ type: "click-advance", cardId });
        }
      }
      if (state.runner.tags > 0) {
        for (const cardId of state.runner.rig.resources) {
          if (!canTrashResource(state, cardId)) actions.push({ type: "click-trash-resource", targetId: cardId });
        }
      }
      if (!canPurge(state)) actions.push({ type: "click-purge" });
    }
    // Rez (non-ice) and score are available in any paid-ability window on the
    // Corp's own turn (CR §5.6.1b/5.6.2a/5.6.3b), not only the action phase.
    for (const server of Object.values(state.corp.servers)) {
      for (const cardId of server.root) {
        if (!canRez(state, cardId)) actions.push({ type: "rez", cardId });
        if (!canScore(state, cardId)) actions.push({ type: "score", cardId });
      }
    }
  } else {
    if (isActionPhase) {
      for (const cardId of state.runner.grip) {
        const card = state.cards[cardId]!;
        const def = getCard(card.code);
        if (["program", "hardware", "resource"].includes(def.typeCode) && !canInstallRunner(state, cardId)) {
          actions.push({ type: "click-install", cardId });
        }
        if (def.typeCode === "event" && !canPlay(state, cardId)) {
          actions.push({ type: "play", cardId });
        }
      }
      if (!canRemoveTag(state)) actions.push({ type: "click-remove-tag" });
    }
  }

  return actions;
}
