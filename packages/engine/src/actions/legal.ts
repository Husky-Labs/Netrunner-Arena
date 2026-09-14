import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import type { GameState } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import { currentEncounterIce } from "../phases/run.js";
import type { Side } from "../state/side.js";
import { canUseAbility } from "./ability.js";
import { breakChoices, canBreakSubroutines, canPumpStrength } from "./breaker.js";
import { canAfford } from "./costs.js";
import { canInstallCorp, canInstallRunner } from "./install.js";
import { canAdvance, canPurge, canRemoveTag, canTrashResource } from "./misc.js";
import { canPlay } from "./play.js";
import { canRez, canScore } from "./rezScore.js";
import type { Action } from "./types.js";

const CLICK_CREDIT_COST = { clicks: 1, credits: 0 };
const CLICK_RUN_COST = { clicks: 1, credits: 0 };

function allDestinations(state: GameState): { serverId: ServerId }[] {
  return (Object.keys(state.corp.servers) as ServerId[]).map((serverId) => ({ serverId }));
}

function allInstalledIce(state: GameState): InstanceId[] {
  return Object.values(state.corp.servers).flatMap((s) => s.ice);
}

function legalAbilityActions(state: GameState, cardIds: readonly InstanceId[]): Action[] {
  const actions: Action[] = [];
  for (const cardId of cardIds) {
    const script = getCardScript(state.cards[cardId]!.code);
    script?.abilities?.forEach((_, abilityIndex) => {
      if (!canUseAbility(state, cardId, abilityIndex)) actions.push({ type: "use-ability", cardId, abilityIndex });
    });
  }
  return actions;
}

function legalRunActions(state: GameState, side: Side): Action[] {
  const run = state.run;
  if (!run) return [];
  const actions: Action[] = [];

  if (run.phase === "approach-ice" && side === "corp") {
    const iceId = state.corp.servers[run.attackedServer]?.ice[run.approachIndex];
    if (iceId) {
      if (!canRez(state, iceId)) actions.push({ type: "rez", cardId: iceId });
      actions.push({ type: "no-rez" });
    }
  }

  // The Runner is about to approach the server: the Corp may rez cards in
  // its root, then no-rez lets the Runner in.
  if (run.phase === "approach-server" && side === "corp") {
    for (const cardId of state.corp.servers[run.attackedServer]?.root ?? []) {
      if (!canRez(state, cardId)) actions.push({ type: "rez", cardId });
    }
    actions.push({ type: "no-rez" });
  }

  if (run.phase === "encounter-ice" && side === "runner") {
    const iceId = currentEncounterIce(state);
    if (iceId) {
      // Bioroid ice can break its own subroutines against the Runner's
      // clicks (e.g. Ansel 1.0, Brân 1.0) — the "breaker" candidate set
      // includes the ice itself, not just the Runner's rig.
      for (const breakerId of [...state.runner.rig.programs, iceId]) {
        const script = getCardScript(state.cards[breakerId]!.code);
        script?.breakAbilities?.forEach((_, abilityIndex) => {
          if (canBreakSubroutines(state, breakerId, abilityIndex)) return;
          // When one use can't break every eligible subroutine, each choice of which is its own action.
          const choices = breakChoices(state, breakerId, abilityIndex);
          if (choices.length <= 1) {
            actions.push({ type: "break-subroutines", breakerId, abilityIndex });
          } else {
            for (const subroutineIndices of choices) actions.push({ type: "break-subroutines", breakerId, abilityIndex, subroutineIndices });
          }
        });
        script?.pumpAbilities?.forEach((_, abilityIndex) => {
          if (!canPumpStrength(state, breakerId, abilityIndex)) {
            actions.push({ type: "pump-strength", breakerId, abilityIndex });
          }
        });
      }
    }
    actions.push({ type: "continue-encounter" });
  }

  if (run.phase === "movement" && side === "runner") {
    actions.push({ type: "jack-out" });
    actions.push({ type: "continue-movement" });
  }

  return actions;
}

/**
 * Whose decision is it right now? This is NOT always `state.turn.activePlayer`
 * — a run only ever starts during the Runner's action phase, but mid-run
 * decisions can belong to either side regardless (the Corp decides
 * rez/no-rez during Approach Ice while it's still nominally "the Runner's
 * turn"). Every consumer that drives the game loop (the bot-vs-bot sim
 * harness, the web app, tests) needs this exact logic; live in one place
 * rather than have each reimplement (and potentially get wrong) the same
 * `pendingPrompt` / `turn.activePlayer` fallback.
 */
export function decidingSide(state: GameState): Side {
  if (state.pendingPrompt) return state.pendingPrompt.player;
  if (state.run) {
    if (legalActions(state, "corp").length > 0) return "corp";
    if (legalActions(state, "runner").length > 0) return "runner";
  }
  return state.turn.activePlayer;
}

/**
 * `legalActions` is exhaustive and authoritative (spec §3.4): anything the
 * UI can offer, and anything the AI can choose, must come from this list.
 */
export function legalActions(state: GameState, side: Side): Action[] {
  if (state.winner !== null) return [];

  if (state.pendingPrompt) {
    if (state.pendingPrompt.player !== side) return [];
    if (state.pendingPrompt.kind === "discard-to-hand-size" || state.pendingPrompt.kind === "carnivore-grip-cost") {
      return (state.pendingPrompt.options as InstanceId[]).map((id) => ({
        type: "resolve-prompt",
        optionId: id,
      }));
    }
    if (state.pendingPrompt.kind === "access-trash-decision" || state.pendingPrompt.kind === "mulligan") {
      return (state.pendingPrompt.options as string[]).map((optionId) => ({ type: "resolve-prompt", optionId }));
    }
    if (["effect-choice", "effect-choice-subroutine", "choose-card", "choose-card-subroutine", "access-order"].includes(state.pendingPrompt.kind)) {
      return (state.pendingPrompt.options as { id: string }[]).map((option) => ({ type: "resolve-prompt", optionId: option.id }));
    }
    return [];
  }

  // Run decisions can belong to either side regardless of whose turn it is
  // (a run only ever happens during the Runner's action phase, but the Corp
  // decides rez/no-rez during it) — handle before the active-player gate.
  if (state.run) return legalRunActions(state, side);

  if (state.turn.activePlayer !== side) return [];

  const actions: Action[] = [];
  const isActionPhase = state.turn.phase === "corp-action" || state.turn.phase === "runner-action";

  if (isActionPhase && canAfford(state, side, CLICK_CREDIT_COST)) {
    actions.push({ type: "click-credit" });
    // Offered even with an empty Stack or R&D: basic actions are "always available" (CR §5.2.3,
    // §5.2.6a, §5.2.7a) and only the click must be payable (§1.16.1). The draw then does as much
    // as it can (§1.2.4): nothing for the Runner, a loss for the Corp (§1.7.2c).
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
      const allCorpInstalled = [
        state.corp.identity,
        ...Object.values(state.corp.servers).flatMap((s) => [...s.ice, ...s.root]),
      ];
      actions.push(...legalAbilityActions(state, allCorpInstalled));
    }
    // Rez (non-ice) and score are available in any paid-ability window on the
    // Corp's own turn (CR §5.6.1b/5.6.2a/5.6.3b), not only the action phase.
    for (const server of Object.values(state.corp.servers)) {
      for (const cardId of server.root) {
        if (!canRez(state, cardId)) actions.push({ type: "rez", cardId });
        if (!canScore(state, cardId)) actions.push({ type: "score", cardId });
      }
    }
    // The action phase only waits at 0 clicks in the window after the last click (phases/turn.ts).
    if (state.turn.phase === "corp-action" && state.corp.clicks === 0) actions.push({ type: "pass" });
  } else {
    if (isActionPhase) {
      for (const cardId of state.runner.grip) {
        const card = state.cards[cardId]!;
        const def = getCard(card.code);
        if (["program", "hardware", "resource"].includes(def.typeCode)) {
          if (def.subtypes.includes("Trojan")) {
            for (const hostId of allInstalledIce(state)) {
              if (!canInstallRunner(state, cardId, hostId)) {
                actions.push({ type: "click-install", cardId, hostTarget: hostId });
              }
            }
          } else if (!canInstallRunner(state, cardId)) {
            actions.push({ type: "click-install", cardId });
          }
        }
        if (def.typeCode === "event" && !canPlay(state, cardId)) {
          actions.push({ type: "play", cardId });
        }
      }
      if (!canRemoveTag(state)) actions.push({ type: "click-remove-tag" });
      if (canAfford(state, "runner", CLICK_RUN_COST)) {
        for (const serverId of Object.keys(state.corp.servers) as ServerId[]) {
          actions.push({ type: "run", serverId });
        }
      }
      actions.push(
        ...legalAbilityActions(state, [
          state.runner.identity,
          ...state.runner.rig.programs,
          ...state.runner.rig.hardware,
          ...state.runner.rig.resources,
        ])
      );
    }
  }

  return actions;
}
