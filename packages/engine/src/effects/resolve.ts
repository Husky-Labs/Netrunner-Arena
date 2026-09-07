import { getCard } from "@netrunner/data";
import { drawForCorp, drawForRunner } from "../actions/draw.js";
import { gainCredits } from "../actions/costs.js";
import type { GameEvent } from "../actions/types.js";
import { getCardScript } from "../cards/registry.js";
import { ownerOfZone } from "../state/card.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import type { Prompt } from "../state/prompt.js";
import type { ServerId } from "../state/ids.js";
import type { RunState } from "../state/run.js";
import { getServer, moveCard, updateCard } from "../state/zones.js";
import { nextInt, shuffle } from "../util/rng.js";
import type { Condition, Effect } from "./types.js";

/** Context a handful of self-referential effects need — the source card, when resolving from one (subroutines, activated/triggered abilities on an installed card). */
export interface EffectContext {
  selfId?: InstanceId;
  /** The subject of the event a trigger fired on (e.g. the card that was just installed) — set only when resolving a TriggeredAbility.effect. */
  eventCardId?: InstanceId;
  /** The server a trigger's event happened in/against, if it carried one (e.g. "scored" now carries the agenda's source server) — e.g. Malapert Data Vault: "whenever you score an agenda from the root of THIS SERVER". */
  eventServerId?: ServerId;
  /** A numeric amount carried by the triggering event, if any (e.g. "run-complete"'s accessCount) — e.g. Zahya Sadeghi: "gain 1 credit for each time you accessed a card during that run". */
  eventAccessCount?: number;
  /**
   * Set only by `resolveUnbrokenSubroutines` (phases/run.ts) when resolving
   * one subroutine's effect. Lets the `choice` effect distinguish "this
   * choice paused mid-subroutine-resolution" (needs `applyResolvePrompt` to
   * transition the run onward once answered) from "this choice came from
   * an unrelated trigger that merely happens to fire while the same ice is
   * being encountered" (e.g. Funhouse's own "when encountered" trigger) —
   * checking only whether the prompt's source equals the current ice isn't
   * enough, since both cases can have that be true.
   */
  midSubroutineResolution?: boolean;
}

export function evaluateCondition(state: GameState, condition: Condition, context: EffectContext = {}): boolean {
  switch (condition.kind) {
    case "clicksRemaining": {
      const player = condition.side === "corp" ? state.corp : state.runner;
      return player.clicks >= condition.atLeast;
    }
    case "runnerTagged":
      return state.runner.tags > 0;
    case "runnerCreditsAtMost":
      return state.runner.credits <= condition.amount;
    case "hqNonEmpty":
      return state.corp.hq.length > 0;
    case "archivesFaceDownNonEmpty":
      return state.corp.archivesFaceDown.length > 0;
    case "madeSuccessfulRunThisTurn":
      return state.runner.madeSuccessfulRunThisTurn;
    case "madeSuccessfulRunLastTurn":
      return state.runner.madeSuccessfulRunLastTurn;
    case "selfVirusCounterAtLeast": {
      const virus = (context.selfId ? state.cards[context.selfId]?.counters.virus : 0) ?? 0;
      return virus >= condition.amount;
    }
    case "selfCreditCounterAtMost": {
      const credit = (context.selfId ? state.cards[context.selfId]?.counters.credit : 0) ?? 0;
      return credit <= condition.amount;
    }
    case "selfAdvancementCounterAtLeast": {
      const advancement = (context.selfId ? state.cards[context.selfId]?.counters.advancement : 0) ?? 0;
      return advancement >= condition.amount;
    }
    case "selfProtectingRemote": {
      if (!context.selfId) return false;
      return Object.entries(state.corp.servers).some(
        ([serverId, server]) => serverId.startsWith("remote-") && server.ice.includes(context.selfId!)
      );
    }
    case "selfServerIsRunTarget": {
      if (!context.selfId || !state.run) return false;
      return Object.entries(state.corp.servers).some(
        ([serverId, server]) =>
          serverId === state.run!.attackedServer && (server.ice.includes(context.selfId!) || server.root.includes(context.selfId!))
      );
    }
    case "selfServerEqualsEventServer": {
      if (!context.selfId || !context.eventServerId) return false;
      return Object.entries(state.corp.servers).some(
        ([serverId, server]) =>
          serverId === context.eventServerId && (server.ice.includes(context.selfId!) || server.root.includes(context.selfId!))
      );
    }
    case "not":
      return !evaluateCondition(state, condition.condition, context);
  }
}

/** Ends the run immediately from any phase (spec §6.4) — an interrupt, not a return value. */
export function endRun(state: GameState, successful: boolean): { state: GameState; events: GameEvent[] } {
  if (!state.run) return { state, events: [] };
  const next: GameState = { ...state, run: { ...state.run, phase: "run-ends", successful } };
  return { state: next, events: [{ kind: "run-ends", successful }] };
}

/**
 * Damage (CR §10.4): trashes `amount` cards chosen at RANDOM from the
 * Runner's grip. If the grip has fewer cards than the damage dealt, the
 * Runner is flatlined immediately (spec §5.4) — this is a continuous state
 * check, not deferred to a phase boundary.
 */
function dealDamage(state: GameState, amount: number): { state: GameState; events: GameEvent[] } {
  if (amount <= 0) return { state, events: [] };
  if (amount > state.runner.grip.length) {
    return { state: { ...state, winner: "corp" }, events: [{ kind: "flatlined", cause: "damage" }] };
  }
  let current = state;
  const events: GameEvent[] = [];
  let remaining = [...state.runner.grip];
  for (let i = 0; i < amount; i++) {
    const draw = nextInt(current.rng, remaining.length);
    current = { ...current, rng: draw.state };
    const cardId = remaining[draw.value]!;
    remaining = remaining.filter((id) => id !== cardId);
    current = moveCard(current, cardId, { kind: "heap" });
    events.push({ kind: "damage-trashed", cardId });
  }
  return { state: current, events };
}

/**
 * Starts a run exactly like the `run` action does (see phases/run.ts's
 * `startRun`), but from within effect resolution — duplicated rather than
 * imported to avoid a module cycle (phases/run.ts itself imports from this
 * file). Records the server in `ranServersThisTurn` the same way, so "a
 * central server you have not run this turn" (Red Team) sees it correctly
 * regardless of which path initiated the run.
 */
function startRunFromEffect(
  state: GameState,
  serverId: ServerId,
  accessBonus: number | undefined,
  onSuccess: Effect | undefined,
  onSuccessSelfId?: InstanceId,
  rezCostModifier?: number
): { state: GameState; events: GameEvent[] } {
  const server = getServer(state, serverId);
  const run: RunState = {
    attackedServer: serverId,
    phase: "initiation",
    approachIndex: server.ice.length - 1,
    successful: false,
    brokenSubroutines: {},
    strengthBoosts: {},
    accessCountModifier: accessBonus ?? 0,
    rezCostModifier: rezCostModifier ?? 0,
    badPublicityFund: state.corp.badPublicity,
    breach: null,
    onSuccessEffect: onSuccess ?? null,
    onSuccessSelfId: onSuccessSelfId ?? null,
    stoleAgendaDuringRun: false,
    accessCount: 0,
    cannotStealOrTrashThisRun: false,
  };
  const next: GameState = { ...state, run, runner: { ...state.runner, ranServersThisTurn: [...state.runner.ranServersThisTurn, serverId] } };
  return { state: next, events: [{ kind: "run-initiated", serverId }] };
}

/** Interprets one Effect against `state` (spec §7.2 — effects are data, the engine resolves them). */
export function resolveEffect(
  state: GameState,
  effect: Effect,
  context: EffectContext = {}
): { state: GameState; events: GameEvent[] } {
  switch (effect.kind) {
    case "gainCreditsPerSelfVirusCounter": {
      if (!context.selfId) return { state, events: [] };
      const virus = state.cards[context.selfId]?.counters.virus ?? 0;
      const amount = virus * effect.perCounter;
      return {
        state: gainCredits(state, effect.side, amount),
        events: [{ kind: "gained-credits", side: effect.side, amount }],
      };
    }
    case "addVirusCounterToSelf": {
      if (!context.selfId) return { state, events: [] };
      const next = updateCard(state, context.selfId, (c) => ({
        ...c,
        counters: { ...c.counters, virus: c.counters.virus + effect.amount },
      }));
      return { state: next, events: [{ kind: "virus-counter-added", cardId: context.selfId, amount: effect.amount }] };
    }
    case "endTheRun":
      return endRun(state, false);
    case "gainCredits":
      return {
        state: gainCredits(state, effect.side, effect.amount),
        events: [{ kind: "gained-credits", side: effect.side, amount: effect.amount }],
      };
    case "loseCredits": {
      // Losing credits you don't have just takes what's there — never goes negative.
      const player = effect.side === "corp" ? state.corp : state.runner;
      const amount = Math.min(effect.amount, player.credits);
      return {
        state: gainCredits(state, effect.side, -amount),
        events: [{ kind: "lost-credits", side: effect.side, amount }],
      };
    }
    case "netDamage":
      return dealDamage(state, effect.amount);
    case "netDamageThenEndRunIfOddCost": {
      const result = dealDamage(state, effect.amount);
      const trashedIds = result.events.filter((e) => e.kind === "damage-trashed").map((e) => e.cardId as InstanceId);
      const oddCostTrashed = trashedIds.some((id) => {
        const card = state.cards[id]; // read from the pre-damage state — the card is in the heap now
        if (!card) return false;
        const def = getCard(card.code);
        const cost = ("cost" in def ? def.cost : null) ?? 0;
        return cost > 0 && cost % 2 === 1;
      });
      if (!oddCostTrashed) return result;
      const ended = endRun(result.state, false);
      return { state: ended.state, events: [...result.events, ...ended.events] };
    }
    case "netDamagePerSelfAdvancementCounter": {
      const advancement = (context.selfId ? state.cards[context.selfId]?.counters.advancement : 0) ?? 0;
      return dealDamage(state, effect.base + advancement);
    }
    case "meatDamage":
      return dealDamage(state, effect.amount);
    case "meatDamagePerSelfAdvancementCounter": {
      const advancement = (context.selfId ? state.cards[context.selfId]?.counters.advancement : 0) ?? 0;
      return dealDamage(state, effect.base + advancement);
    }
    case "drawCards":
      return effect.side === "corp" ? drawForCorp(state, effect.amount) : drawForRunner(state, effect.amount);
    case "gainClicks": {
      const next: GameState =
        effect.side === "corp"
          ? { ...state, corp: { ...state.corp, clicks: state.corp.clicks + effect.amount } }
          : { ...state, runner: { ...state.runner, clicks: state.runner.clicks + effect.amount } };
      return { state: next, events: [{ kind: "gained-clicks", side: effect.side, amount: effect.amount }] };
    }
    case "loseClicks": {
      const next: GameState =
        effect.side === "corp"
          ? { ...state, corp: { ...state.corp, clicks: Math.max(0, state.corp.clicks - effect.amount) } }
          : { ...state, runner: { ...state.runner, clicks: Math.max(0, state.runner.clicks - effect.amount) } };
      return { state: next, events: [{ kind: "lost-clicks", side: effect.side, amount: effect.amount }] };
    }
    case "giveTag":
      return {
        state: { ...state, runner: { ...state.runner, tags: state.runner.tags + effect.amount } },
        events: [{ kind: "tagged", amount: effect.amount }],
      };
    case "removeTag": {
      const amount = Math.min(effect.amount, state.runner.tags);
      return {
        state: { ...state, runner: { ...state.runner, tags: state.runner.tags - amount } },
        events: [{ kind: "tag-removed", amount }],
      };
    }
    case "modifyMaxHandSize": {
      const next: GameState =
        effect.side === "corp"
          ? { ...state, corp: { ...state.corp, handSizeModifier: state.corp.handSizeModifier + effect.amount } }
          : { ...state, runner: { ...state.runner, handSizeModifier: state.runner.handSizeModifier + effect.amount } };
      return { state: next, events: [{ kind: "max-hand-size-modified", side: effect.side, amount: effect.amount }] };
    }
    case "modifyMaxMemoryUnits": {
      const next: GameState = {
        ...state,
        runner: { ...state.runner, memoryUnits: { ...state.runner.memoryUnits, available: state.runner.memoryUnits.available + effect.amount } },
      };
      return { state: next, events: [{ kind: "max-mu-modified", amount: effect.amount }] };
    }
    case "trashRandomInstalledRunnerCard": {
      const rig = state.runner.rig;
      const types = effect.cardTypes ?? (["program", "hardware", "resource"] as const);
      const pool = types.flatMap((t) => (t === "program" ? rig.programs : t === "hardware" ? rig.hardware : rig.resources));
      if (pool.length === 0) return { state, events: [] };
      const draw = nextInt(state.rng, pool.length);
      const cardId = pool[draw.value]!;
      const next = moveCard({ ...state, rng: draw.state }, cardId, { kind: "heap" });
      return { state: next, events: [{ kind: "trashed", side: "runner", cardId, by: "corp" }] };
    }
    case "advanceRandomEligibleCard": {
      const installed = Object.values(state.corp.servers).flatMap((s) => [...s.ice, ...s.root]);
      const pool = effect.excludeInstalledThisTurn ? installed.filter((id) => !state.cards[id]?.flags.installedThisTurn) : installed;
      if (pool.length === 0) return { state, events: [] };
      const draw = nextInt(state.rng, pool.length);
      const cardId = pool[draw.value]!;
      const next = updateCard({ ...state, rng: draw.state }, cardId, (c) => ({ ...c, counters: { ...c.counters, advancement: c.counters.advancement + effect.amount } }));
      return { state: next, events: [{ kind: "advanced", cardId, previousAdvancementCount: state.cards[cardId]!.counters.advancement }] };
    }
    case "moveRandomCardArchivesToHQ": {
      const pool = [...state.corp.archivesFaceUp, ...state.corp.archivesFaceDown];
      if (pool.length === 0) return { state, events: [] };
      const draw = nextInt(state.rng, pool.length);
      const cardId = pool[draw.value]!;
      const next = moveCard({ ...state, rng: draw.state }, cardId, { kind: "hq" });
      return { state: next, events: [{ kind: "moved-to-hq", cardId }] };
    }
    case "trashRandomFromHQ": {
      let current = state;
      const events: GameEvent[] = [];
      for (let i = 0; i < effect.count; i++) {
        const hq = current.corp.hq;
        if (hq.length === 0) break;
        const draw = nextInt(current.rng, hq.length);
        current = { ...current, rng: draw.state };
        const cardId = hq[draw.value]!;
        current = moveCard(current, cardId, { kind: "archives", faceup: true });
        events.push({ kind: "trashed", side: "corp", cardId, by: "corp" });
      }
      return { state: current, events };
    }
    case "shuffleRandomFromArchivesIntoRD": {
      let current = state;
      const moved: InstanceId[] = [];
      for (let i = 0; i < effect.count; i++) {
        const pool = [...current.corp.archivesFaceUp, ...current.corp.archivesFaceDown];
        if (pool.length === 0) break;
        const draw = nextInt(current.rng, pool.length);
        current = { ...current, rng: draw.state };
        const cardId = pool[draw.value]!;
        current = moveCard(current, cardId, { kind: "rd" });
        moved.push(cardId);
      }
      const shuffled = shuffle(current.corp.rd, current.rng);
      current = { ...current, rng: shuffled.state, corp: { ...current.corp, rd: shuffled.result } };
      return { state: current, events: [{ kind: "shuffled-into-rd", cardIds: moved }] };
    }
    case "rezRandomUnrezzedIceIgnoringCost": {
      const allIce = Object.values(state.corp.servers).flatMap((s) => s.ice);
      const eligible = allIce.filter((id) => !state.cards[id]!.rezzed);
      if (eligible.length === 0) return { state, events: [] };
      const draw = nextInt(state.rng, eligible.length);
      const cardId = eligible[draw.value]!;
      const next = updateCard({ ...state, rng: draw.state }, cardId, (c) => ({ ...c, rezzed: true }));
      return { state: next, events: [{ kind: "rezzed", cardId }] };
    }
    case "shuffleRandomFromHQIntoRD": {
      let current = state;
      const moved: InstanceId[] = [];
      for (let i = 0; i < effect.count; i++) {
        const hq = current.corp.hq;
        if (hq.length === 0) break;
        const draw = nextInt(current.rng, hq.length);
        current = { ...current, rng: draw.state };
        const cardId = hq[draw.value]!;
        current = moveCard(current, cardId, { kind: "rd" });
        moved.push(cardId);
      }
      const shuffled = shuffle(current.corp.rd, current.rng);
      current = { ...current, rng: shuffled.state, corp: { ...current.corp, rd: shuffled.result } };
      return { state: current, events: [{ kind: "shuffled-into-rd", cardIds: moved }] };
    }
    case "sequence": {
      let current = state;
      const events: GameEvent[] = [];
      for (const step of effect.effects) {
        const result = resolveEffect(current, step, context);
        current = result.state;
        events.push(...result.events);
        if (current.run?.phase === "run-ends" || current.winner !== null || current.pendingPrompt !== null) break;
      }
      return { state: current, events };
    }
    case "ifThen": {
      const branch = evaluateCondition(state, effect.condition, context) ? effect.then : effect.else;
      return branch ? resolveEffect(state, branch, context) : { state, events: [] };
    }
    case "addVirusCounterToEventCard": {
      const targetId = context.eventCardId;
      if (!targetId) return { state, events: [] };
      const target = state.cards[targetId];
      if (!target || !getCard(target.code).subtypes.includes("Virus")) return { state, events: [] };
      const next = updateCard(state, targetId, (c) => ({ ...c, counters: { ...c.counters, virus: c.counters.virus + effect.amount } }));
      return { state: next, events: [{ kind: "virus-counter-added", cardId: targetId, amount: effect.amount }] };
    }
    case "derezHostIce": {
      const hostId = context.selfId ? state.cards[context.selfId]?.hostedOn : null;
      if (!hostId) return { state, events: [] };
      const next = updateCard(state, hostId, (c) => ({ ...c, rezzed: false }));
      return { state: next, events: [{ kind: "derezzed", cardId: hostId }] };
    }
    case "loadCreditsToSelf": {
      if (!context.selfId) return { state, events: [] };
      const next = updateCard(state, context.selfId, (c) => ({ ...c, counters: { ...c.counters, credit: c.counters.credit + effect.amount } }));
      return { state: next, events: [{ kind: "credits-loaded", cardId: context.selfId, amount: effect.amount }] };
    }
    case "takeCreditsFromSelf": {
      if (!context.selfId) return { state, events: [] };
      const card = state.cards[context.selfId];
      if (!card) return { state, events: [] };
      const amount = Math.min(effect.amount, card.counters.credit);
      let next = updateCard(state, context.selfId, (c) => ({ ...c, counters: { ...c.counters, credit: c.counters.credit - amount } }));
      next = gainCredits(next, effect.side, amount);
      return { state: next, events: [{ kind: "credits-taken", cardId: context.selfId, side: effect.side, amount }] };
    }
    case "takeAllCreditsFromSelf": {
      if (!context.selfId) return { state, events: [] };
      const card = state.cards[context.selfId];
      if (!card) return { state, events: [] };
      const amount = card.counters.credit;
      let next = updateCard(state, context.selfId, (c) => ({ ...c, counters: { ...c.counters, credit: 0 } }));
      next = gainCredits(next, effect.side, amount);
      return { state: next, events: [{ kind: "credits-taken", cardId: context.selfId, side: effect.side, amount }] };
    }
    case "netDamageEqualToAgendaPointsScoredThisTurn":
      return dealDamage(state, state.corp.agendaPointsScoredThisTurn);
    case "lockScoringThisTurn":
      return { state: { ...state, corp: { ...state.corp, cannotScoreThisTurn: true } }, events: [{ kind: "scoring-locked" }] };
    case "searchStackForIcebreakerAndMaybeInstall": {
      const stack = state.runner.stack;
      const eligible = stack.filter((id) => getCard(state.cards[id]!.code).subtypes.includes("Icebreaker"));
      if (eligible.length === 0) return { state, events: [] };
      const draw = nextInt(state.rng, eligible.length);
      const cardId = eligible[draw.value]!;
      let next: GameState = { ...state, rng: draw.state };
      const events: GameEvent[] = [{ kind: "revealed", cardId }];
      const def = getCard(next.cards[cardId]!.code);

      if (next.runner.madeSuccessfulRunThisTurn) {
        next = moveCard(next, cardId, { kind: "rig-program" });
        const memoryCost = def.typeCode === "program" ? (def.memoryCost ?? 0) : 0;
        next = { ...next, runner: { ...next.runner, memoryUnits: { ...next.runner.memoryUnits, used: next.runner.memoryUnits.used + memoryCost } } };
        events.push({ kind: "installed", side: "runner", cardId });
        const onInstall = getCardScript(def.code)?.onInstall;
        if (onInstall) {
          const result = resolveEffect(next, onInstall, { selfId: cardId });
          next = result.state;
          events.push(...result.events);
        }
      } else {
        next = moveCard(next, cardId, { kind: "grip" });
      }

      const shuffled = shuffle(next.runner.stack, next.rng);
      next = { ...next, rng: shuffled.state, runner: { ...next.runner, stack: shuffled.result } };
      return { state: next, events };
    }
    case "installFreeFromGrip": {
      const grip = state.runner.grip;
      const eligible = grip.filter((id) => {
        const c = state.cards[id];
        if (!c) return false;
        const cardDef = getCard(c.code);
        if (!["program", "hardware", "resource"].includes(cardDef.typeCode)) return false;
        if (effect.cardTypes && !effect.cardTypes.includes(cardDef.typeCode as "program" | "hardware" | "resource")) return false;
        if (cardDef.subtypes.includes("Trojan")) return false; // needs a host-ice choice too — see effects/types.ts
        if (cardDef.typeCode === "program") {
          const memoryCost = cardDef.memoryCost ?? 0;
          const available = state.runner.memoryUnits.available - state.runner.memoryUnits.used;
          if (memoryCost > available) return false;
        }
        return true;
      });
      if (eligible.length === 0) return { state, events: [] };
      const options = [
        ...eligible.map((id) => ({ id, label: getCard(state.cards[id]!.code).title, effect: { kind: "installFreeGripCard" as const, cardId: id } })),
        { id: "decline", label: "Decline", effect: { kind: "sequence" as const, effects: [] } },
      ];
      return resolveEffect(state, { kind: "choice", side: effect.side, options }, context);
    }
    case "installFreeGripCard": {
      const card = state.cards[effect.cardId];
      if (!card) return { state, events: [] };
      const def = getCard(card.code);
      const zoneKind = def.typeCode === "program" ? "rig-program" : def.typeCode === "hardware" ? "rig-hardware" : "rig-resource";
      let next = moveCard(state, effect.cardId, { kind: zoneKind });
      if (def.typeCode === "program") {
        const memoryCost = def.memoryCost ?? 0;
        next = { ...next, runner: { ...next.runner, memoryUnits: { ...next.runner.memoryUnits, used: next.runner.memoryUnits.used + memoryCost } } };
      }
      const events: GameEvent[] = [{ kind: "installed", side: "runner", cardId: effect.cardId }];
      const onInstall = getCardScript(card.code)?.onInstall;
      if (onInstall) {
        const result = resolveEffect(next, onInstall, { selfId: effect.cardId });
        next = result.state;
        events.push(...result.events);
      }
      return { state: next, events };
    }
    case "runEffect": {
      let targets: ServerId[];
      if (typeof effect.servers === "object") {
        targets = [effect.servers.fixed];
      } else if (effect.servers === "any") {
        targets = Object.keys(state.corp.servers) as ServerId[];
      } else if (effect.servers === "hqOrRd") {
        targets = ["hq", "rd"];
      } else {
        const ran = new Set(state.runner.ranServersThisTurn);
        targets = (["hq", "rd", "archives"] as ServerId[]).filter((s) => !ran.has(s));
      }
      if (targets.length === 0) return { state, events: [] };
      const resolvedAccessBonus =
        effect.accessBonus === "selfVirusCounters" ? (context.selfId ? (state.cards[context.selfId]?.counters.virus ?? 0) : 0) : effect.accessBonus;
      if (targets.length === 1) {
        return startRunFromEffect(state, targets[0]!, resolvedAccessBonus, effect.onSuccess, context.selfId, effect.rezCostModifier);
      }
      const options = targets.map((serverId) => ({
        id: serverId,
        label: `Run ${serverId}`,
        effect: {
          kind: "runEffect" as const,
          servers: { fixed: serverId },
          ...(resolvedAccessBonus !== undefined ? { accessBonus: resolvedAccessBonus } : {}),
          ...(effect.onSuccess !== undefined ? { onSuccess: effect.onSuccess } : {}),
          ...(effect.rezCostModifier !== undefined ? { rezCostModifier: effect.rezCostModifier } : {}),
        },
      }));
      return resolveEffect(state, { kind: "choice", side: "runner", options }, context);
    }
    case "endRunUnlessRunnerPaysClicksOrCredits": {
      const options: { id: string; label: string; effect: Effect }[] = [];
      if (state.runner.clicks >= effect.clicks) {
        options.push({ id: "pay-clicks", label: `Spend ${effect.clicks} [click]`, effect: { kind: "loseClicks", side: "runner", amount: effect.clicks } });
      }
      if (state.runner.credits >= effect.credits) {
        options.push({ id: "pay-credits", label: `Pay ${effect.credits} credits`, effect: { kind: "loseCredits", side: "runner", amount: effect.credits } });
      }
      options.push({ id: "decline", label: "End the run", effect: { kind: "endTheRun" } });
      return resolveEffect(state, { kind: "choice", side: "runner", options }, context);
    }
    case "corpMayPayAndTrashHQToEndRun": {
      const options: { id: string; label: string; effect: Effect }[] = [];
      if (state.corp.credits >= effect.credits && state.corp.hq.length >= effect.trashCount) {
        options.push({
          id: "pay",
          label: `Pay ${effect.credits}c, trash ${effect.trashCount} from HQ, end the run`,
          effect: {
            kind: "sequence",
            effects: [
              { kind: "loseCredits", side: "corp", amount: effect.credits },
              { kind: "trashRandomFromHQ", count: effect.trashCount },
              { kind: "endTheRun" },
            ],
          },
        });
      }
      options.push({ id: "decline", label: "Decline", effect: { kind: "sequence", effects: [] } });
      return resolveEffect(state, { kind: "choice", side: "corp", options }, context);
    }
    case "giveTagUnlessRunnerPays": {
      const options: { id: string; label: string; effect: Effect }[] = [];
      if (state.runner.credits >= effect.credits) {
        options.push({ id: "pay", label: `Pay ${effect.credits} credits`, effect: { kind: "loseCredits", side: "runner", amount: effect.credits } });
      }
      options.push({ id: "take-tag", label: `Take ${effect.tagAmount} tag`, effect: { kind: "giveTag", amount: effect.tagAmount } });
      return resolveEffect(state, { kind: "choice", side: "runner", options }, context);
    }
    case "searchRDForNonAgendaToHQ": {
      const eligible = state.corp.rd.filter((id) => getCard(state.cards[id]!.code).typeCode !== "agenda");
      if (eligible.length === 0) return { state, events: [] };
      const draw = nextInt(state.rng, eligible.length);
      const cardId = eligible[draw.value]!;
      let next = moveCard({ ...state, rng: draw.state }, cardId, { kind: "hq" });
      const shuffled = shuffle(next.corp.rd, next.rng);
      next = { ...next, rng: shuffled.state, corp: { ...next.corp, rd: shuffled.result } };
      return { state: next, events: [{ kind: "revealed", cardId }, { kind: "moved-to-hq", cardId }] };
    }
    case "gainCreditsEqualToEventAccessCount": {
      const amount = context.eventAccessCount ?? 0;
      return { state: gainCredits(state, effect.side, amount), events: [{ kind: "gained-credits", side: effect.side, amount }] };
    }
    case "swapRandomTwoInstalledIce": {
      const allIce: { id: InstanceId; serverId: ServerId; index: number }[] = [];
      for (const [serverId, server] of Object.entries(state.corp.servers)) {
        server.ice.forEach((id, index) => allIce.push({ id, serverId: serverId as ServerId, index }));
      }
      if (allIce.length < 2) return { state, events: [] };
      const draw1 = nextInt(state.rng, allIce.length);
      const first = allIce[draw1.value]!;
      const remaining = allIce.filter((_, i) => i !== draw1.value);
      const draw2 = nextInt(draw1.state, remaining.length);
      const second = remaining[draw2.value]!;

      const servers = { ...state.corp.servers };
      if (first.serverId === second.serverId) {
        const arr = [...servers[first.serverId]!.ice];
        arr[first.index] = second.id;
        arr[second.index] = first.id;
        servers[first.serverId] = { ...servers[first.serverId]!, ice: arr };
      } else {
        const arrA = [...servers[first.serverId]!.ice];
        const arrB = [...servers[second.serverId]!.ice];
        arrA[first.index] = second.id;
        arrB[second.index] = first.id;
        servers[first.serverId] = { ...servers[first.serverId]!, ice: arrA };
        servers[second.serverId] = { ...servers[second.serverId]!, ice: arrB };
      }
      const next: GameState = {
        ...state,
        rng: draw2.state,
        corp: { ...state.corp, servers },
        cards: {
          ...state.cards,
          [first.id]: { ...state.cards[first.id]!, zone: { kind: "server-ice", serverId: second.serverId } },
          [second.id]: { ...state.cards[second.id]!, zone: { kind: "server-ice", serverId: first.serverId } },
        },
      };
      return { state: next, events: [{ kind: "ice-swapped", cardIds: [first.id, second.id] }] };
    }
    case "preventStealAndTrashForRun": {
      if (!state.run) return { state, events: [] };
      return { state: { ...state, run: { ...state.run, cannotStealOrTrashThisRun: true } }, events: [] };
    }
    case "choice": {
      const prompt: Prompt = {
        player: effect.side,
        // A distinct kind for a choice that paused mid-subroutine-
        // resolution — see EffectContext.midSubroutineResolution's comment.
        kind: context.midSubroutineResolution ? "effect-choice-subroutine" : "effect-choice",
        options: effect.options,
        min: 1,
        max: 1,
        source: context.selfId ?? null,
      };
      return { state: { ...state, pendingPrompt: prompt }, events: [] };
    }
    case "trashSelf": {
      if (!context.selfId) return { state, events: [] };
      const card = state.cards[context.selfId];
      if (!card) return { state, events: [] };
      const owner = ownerOfZone(card.zone);
      const discard = owner === "corp" ? ({ kind: "archives", faceup: true } as const) : ({ kind: "heap" } as const);
      const next = moveCard(state, context.selfId, discard);
      return { state: next, events: [{ kind: "trashed", side: owner, cardId: context.selfId, by: owner }] };
    }
  }
}
