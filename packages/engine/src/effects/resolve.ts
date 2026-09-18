import { getCard } from "@netrunner/data";
import type { GameEvent } from "../actions/types.js";
import type { GameState } from "../state/game.js";
import { isEffectPrompt, type Prompt } from "../state/prompt.js";
import { isInstalledZone } from "../state/zones.js";
import { cardPool } from "./cardPool.js";
import { resolveCardEffect } from "./cardActions.js";
import { evaluateCondition, selfCounters, type EffectContext } from "./conditions.js";
import { resolveDamageEffect } from "./damage.js";
import { resolveEconomyEffect } from "./economy.js";
import { resolveRunnerInstallEffect } from "./runnerInstalls.js";
import { resolveRunEffect } from "./runs.js";
import type { Effect } from "./types.js";

export { evaluateCondition };
export type { EffectContext };

/**
 * Interprets one Effect against `state` (spec §7.2 — effects are data, the
 * engine resolves them). Control flow (`sequence`, `ifThen`) and questions
 * (`choice`, `chooseCards`) resolve here; every other kind is handled by the
 * module for its area, which this hands it to.
 */
export function resolveEffect(state: GameState, effect: Effect, context: EffectContext = {}): { state: GameState; events: GameEvent[] } {
  switch (effect.kind) {
    case "gainCredits":
    case "loseCredits":
    case "payRunnerCredits":
    case "gainCreditsPerSelfVirusCounter":
    case "gainCreditsEqualToEventAccessCount":
    case "loadCreditsToSelf":
    case "takeCreditsFromSelf":
    case "takeAllCreditsFromSelf":
    case "gainClicks":
    case "loseClicks":
    case "giveTag":
    case "removeTag":
    case "addVirusCounterToSelf":
    case "addVirusCounterToEventCard":
    case "modifyMaxHandSize":
    case "modifyMaxMemoryUnits":
    case "lockScoringThisTurn":
      return resolveEconomyEffect(state, effect, context);
    case "netDamage":
    case "netDamagePerSelfAdvancementCounter":
    case "netDamageEqualToAgendaPointsScoredThisTurn":
    case "netDamageThenEndRunIfOddCost":
    case "meatDamage":
    case "meatDamagePerSelfAdvancementCounter":
      return resolveDamageEffect(state, effect, context);
    case "drawCards":
    case "shuffleRD":
    case "applyCardAction":
    case "finishCorpInstall":
    case "derezHostIce":
    case "trashSelf":
      return resolveCardEffect(state, effect, context);
    case "installFromGrip":
    case "installGripCard":
    case "searchStackForIcebreaker":
    case "revealStackIcebreaker":
    case "installStackCard":
    case "addStackCardToGrip":
    case "shuffleStack":
    case "installRunnerCard":
    case "finishRunnerInstall":
      return resolveRunnerInstallEffect(state, effect, context);
    case "runEffect":
    case "endTheRun":
    case "jackOut":
    case "preventStealAndTrashForRun":
      return resolveRunEffect(state, effect, context);
    case "sequence": {
      let current = state;
      let stepContext = context;
      const events: GameEvent[] = [];
      for (const [i, step] of effect.effects.entries()) {
        // Remember the source card's counters while it's still installed,
        // for the steps after one that trashes it (Clearinghouse).
        const self = stepContext.selfId ? current.cards[stepContext.selfId] : undefined;
        if (self && isInstalledZone(self.zone)) stepContext = { ...stepContext, lastKnownCounters: self.counters };
        const result = resolveEffect(current, step, stepContext);
        current = result.state;
        events.push(...result.events);
        if (current.run?.phase === "run-ends" || current.winner !== null) break;
        const prompt = current.pendingPrompt;
        if (prompt !== null) {
          // A step asked a question: the steps after it run once it's answered.
          const remaining = effect.effects.slice(i + 1);
          if (remaining.length > 0) {
            if (!isEffectPrompt(prompt) || !prompt.resume) throw new Error(`sequence: a "${prompt.kind}" prompt can't carry on to later steps`);
            const then: Effect = { kind: "sequence", effects: prompt.resume.then ? [prompt.resume.then, ...remaining] : remaining };
            current = { ...current, pendingPrompt: { ...prompt, resume: { ...prompt.resume, then } } };
          }
          break;
        }
      }
      return { state: current, events };
    }
    case "ifThen": {
      const branch = evaluateCondition(state, effect.condition, context) ? effect.then : effect.else;
      return branch ? resolveEffect(state, branch, context) : { state, events: [] };
    }
    case "choice": {
      // `{advancement}` is how many advancement counters the source card has now (Clearinghouse's damage).
      const advancement = String(selfCounters(state, context)?.advancement ?? 0);
      const fill = (text: string) => text.replace(/\{advancement\}/g, advancement);
      const prompt: Prompt = {
        player: effect.side,
        // A distinct kind for a choice that paused mid-subroutine-
        // resolution — see EffectContext.midSubroutineResolution's comment.
        kind: context.midSubroutineResolution ? "effect-choice-subroutine" : "effect-choice",
        options: effect.options
          .filter((option) => option.availableWhen === undefined || evaluateCondition(state, option.availableWhen, context))
          .map(({ id, label, effect: optionEffect }) => ({ id, label: fill(label), effect: optionEffect })),
        min: 1,
        max: 1,
        source: context.selfId ?? null,
        resume: { context },
        ...(effect.text ? { text: fill(effect.text) } : {}),
      };
      return { state: { ...state, pendingPrompt: prompt }, events: [] };
    }
    case "chooseCards": {
      const over = effect.count <= 0 || (effect.until !== undefined && evaluateCondition(state, effect.until, context));
      const pool = over ? [] : cardPool(state, effect.pool, context);
      if (pool.length === 0) return effect.afterwards ? resolveEffect(state, effect.afterwards, context) : { state, events: [] };
      const rest: Effect = { ...effect, count: effect.count - 1 };
      const options: { id: string; label: string; effect: Effect }[] = pool.map((id) => ({
        id,
        label: getCard(state.cards[id]!.code).title,
        effect: { kind: "sequence", effects: [{ kind: "applyCardAction", cardId: id, action: effect.action, side: effect.side }, rest] },
      }));
      if (effect.optional) options.push({ id: "done", label: "Done", effect: effect.afterwards ?? { kind: "sequence", effects: [] } });
      const prompt: Prompt = {
        player: effect.side,
        kind: context.midSubroutineResolution ? "choose-card-subroutine" : "choose-card",
        options,
        min: 1,
        max: 1,
        source: context.selfId ?? null,
        resume: { context },
        text: effect.optional || effect.until !== undefined || effect.count === 1 ? effect.text : `${effect.text} (${effect.count} left)`,
        cardAction: effect.action.kind,
        ...(effect.until === undefined ? { picksLeft: effect.count } : {}),
      };
      return { state: { ...state, pendingPrompt: prompt }, events: [] };
    }
  }
}
