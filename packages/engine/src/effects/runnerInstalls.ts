import { getCard, type CardCode } from "@netrunner/data";
import { canPayRunnerCredits } from "../actions/costs.js";
import { canMakeRoomFor, hasMemoryFor, installCost, memoryCostOf, memoryShortfall, payRunnerInstallCredits } from "../actions/installRules.js";
import type { GameEvent } from "../actions/types.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { moveCard, updateCard } from "../state/zones.js";
import { shuffle } from "../util/rng.js";
import { resolveOnInstall } from "./cardActions.js";
import type { EffectContext } from "./conditions.js";
import { resolveEffect } from "./resolve.js";
import type { Effect } from "./types.js";

function shuffleStack(state: GameState): GameState {
  const shuffled = shuffle(state.runner.stack, state.rng);
  return { ...state, rng: shuffled.state, runner: { ...state.runner, stack: shuffled.result } };
}

/** ", trashing programs to free 1 MU" for a program that fits only once installed programs are trashed (CR §8.5.6c). */
function makeRoomNote(state: GameState, code: CardCode): string {
  const shortfall = memoryShortfall(state, code);
  return shortfall > 0 ? `, trashing programs to free ${shortfall} MU` : "";
}

type Handled = Extract<
  Effect,
  {
    kind:
      | "installFromGrip"
      | "installGripCard"
      | "searchStackForIcebreaker"
      | "revealStackIcebreaker"
      | "installStackCard"
      | "addStackCardToGrip"
      | "shuffleStack"
      | "installRunnerCard"
      | "finishRunnerInstall";
  }
>;

/** Runner installs from effects: from the grip (Pantograph), from the stack (Mutual Favor), and trashing programs to make room. */
export function resolveRunnerInstallEffect(state: GameState, effect: Handled, context: EffectContext): { state: GameState; events: GameEvent[] } {
  switch (effect.kind) {
    case "installFromGrip": {
      const grip = state.runner.grip;
      const eligible = grip.filter((id) => {
        const c = state.cards[id];
        if (!c) return false;
        const cardDef = getCard(c.code);
        if (!["program", "hardware", "resource"].includes(cardDef.typeCode)) return false;
        if (effect.cardTypes && !effect.cardTypes.includes(cardDef.typeCode as "program" | "hardware" | "resource")) return false;
        if (cardDef.subtypes.includes("Trojan")) return false; // needs a host-ice choice too — see effects/types.ts
        return canPayRunnerCredits(state, installCost(state, c.code)) && canMakeRoomFor(state, c.code);
      });
      if (eligible.length === 0) return { state, events: [] };
      const options = [
        ...eligible.map((id) => {
          const code = state.cards[id]!.code;
          const label = `${getCard(code).title} (${installCost(state, code)}c)${makeRoomNote(state, code)}`;
          return { id, label, effect: { kind: "installGripCard" as const, cardId: id } };
        }),
        { id: "decline", label: "Decline", effect: { kind: "sequence" as const, effects: [] } },
      ];
      return resolveEffect(state, { kind: "choice", side: effect.side, options }, context);
    }
    case "installGripCard":
      return resolveEffect(state, { kind: "installRunnerCard", cardId: effect.cardId }, context);
    case "searchStackForIcebreaker": {
      const eligible = state.runner.stack.filter((id) => getCard(state.cards[id]!.code).subtypes.includes("Icebreaker"));
      if (eligible.length === 0) return { state: shuffleStack(state), events: [] };
      // One option per distinct icebreaker: copies of the same card are interchangeable.
      const firstOfEachCode = new Map<string, InstanceId>();
      for (const id of eligible) {
        const code = state.cards[id]!.code;
        if (!firstOfEachCode.has(code)) firstOfEachCode.set(code, id);
      }
      const choices = [...firstOfEachCode.values()];
      if (choices.length === 1) return resolveEffect(state, { kind: "revealStackIcebreaker", cardId: choices[0]! }, context);
      const options = choices.map((id) => ({
        id,
        label: getCard(state.cards[id]!.code).title,
        effect: { kind: "revealStackIcebreaker" as const, cardId: id },
      }));
      return resolveEffect(state, { kind: "choice", side: "runner", options }, context);
    }
    case "revealStackIcebreaker": {
      const card = state.cards[effect.cardId];
      if (!card) return { state, events: [] };
      const events: GameEvent[] = [{ kind: "revealed", cardId: effect.cardId, code: card.code }];
      const cost = installCost(state, card.code);
      const canInstall = state.runner.madeSuccessfulRunThisTurn && canPayRunnerCredits(state, cost) && canMakeRoomFor(state, card.code);
      const title = getCard(card.code).title;
      const next = canInstall
        ? resolveEffect(
            state,
            {
              kind: "choice",
              side: "runner",
              options: [
                {
                  id: "install",
                  label: `Install ${title} (${cost}c)${makeRoomNote(state, card.code)}`,
                  effect: { kind: "installStackCard", cardId: effect.cardId },
                },
                { id: "grip", label: `Add ${title} to your grip`, effect: { kind: "addStackCardToGrip", cardId: effect.cardId } },
              ],
            },
            context
          )
        : resolveEffect(state, { kind: "addStackCardToGrip", cardId: effect.cardId }, context);
      return { state: next.state, events: [...events, ...next.events] };
    }
    case "installStackCard":
      // The stack is shuffled once the icebreaker is installed, after any trashing to make room for it.
      return resolveEffect(state, { kind: "installRunnerCard", cardId: effect.cardId, afterwards: { kind: "shuffleStack" } }, context);
    case "addStackCardToGrip": {
      if (!state.cards[effect.cardId]) return { state, events: [] };
      const next = moveCard(state, effect.cardId, { kind: "grip" });
      return { state: shuffleStack(next), events: [{ kind: "added-to-grip", cardId: effect.cardId }] };
    }
    case "shuffleStack":
      return { state: shuffleStack(state), events: [] };
    case "installRunnerCard": {
      const card = state.cards[effect.cardId];
      if (!card) return { state, events: [] };
      // Trashing to make room comes before paying (CR §8.5.16c-d). A card that fits asks nothing.
      return resolveEffect(
        state,
        {
          kind: "chooseCards",
          side: "runner",
          pool: { zone: "installedRunner", cardTypes: ["program"] },
          action: { kind: "trash" },
          count: state.runner.rig.programs.length,
          until: { kind: "selfFitsInMemory" },
          text: `Installing ${getCard(card.code).title} (${memoryCostOf(card.code)} MU): trash installed programs until it fits`,
          afterwards: { ...effect, kind: "finishRunnerInstall" },
        },
        { selfId: effect.cardId }
      );
    }
    case "finishRunnerInstall": {
      const card = state.cards[effect.cardId];
      let installed: { state: GameState; events: GameEvent[] } = { state, events: [] };
      // Only from where it waited, and only if it fits, which it does unless something changed the memory limit meanwhile.
      if (card && (card.zone.kind === "grip" || card.zone.kind === "stack") && hasMemoryFor(state, card.code)) {
        const typeCode = getCard(card.code).typeCode;
        const zoneKind = typeCode === "program" ? "rig-program" : typeCode === "hardware" ? "rig-hardware" : "rig-resource";
        // moveCard() takes care of the memory a program uses.
        let next = moveCard(payRunnerInstallCredits(state, card.code), effect.cardId, { kind: zoneKind });
        const hostId = effect.hostTarget;
        if (hostId && next.cards[hostId]) {
          next = updateCard(next, effect.cardId, (c) => ({ ...c, hostedOn: hostId }));
          next = updateCard(next, hostId, (c) => ({ ...c, hosted: [...c.hosted, effect.cardId] }));
        }
        installed = resolveOnInstall(next, effect.cardId, [{ kind: "installed", side: "runner", cardId: effect.cardId }]);
      }
      if (!effect.afterwards) return installed;
      const after = resolveEffect(installed.state, effect.afterwards, context);
      return { state: after.state, events: [...installed.events, ...after.events] };
    }
  }
}
