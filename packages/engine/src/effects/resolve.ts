import { getCard, type CardCode } from "@netrunner/data";
import { drawForCorp, drawForRunner } from "../actions/draw.js";
import { canPayRunnerCredits, gainCredits, payRunnerCredits, runnerSpendableCredits } from "../actions/costs.js";
import {
  affordableCorpDestinations,
  agendaOrAssetInRoot,
  canMakeRoomFor,
  hasMemoryFor,
  installCost,
  memoryCostOf,
  memoryShortfall,
  payRunnerInstallCredits,
  placeCorpCard,
} from "../actions/installRules.js";
import type { GameEvent } from "../actions/types.js";
import { getCardScript } from "../cards/registry.js";
import { ownerOfZone, type Counters, type ZoneRef } from "../state/card.js";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import { isEffectPrompt, type Prompt } from "../state/prompt.js";
import type { ServerId } from "../state/ids.js";
import type { RunState } from "../state/run.js";
import { getServer, moveCard, updateCard } from "../state/zones.js";
import { nextInt, shuffle } from "../util/rng.js";
import { centralsNotRunThisTurn, evaluateCondition, type EffectContext } from "./conditions.js";
import type { CardPool, Effect } from "./types.js";

export { evaluateCondition };
export type { EffectContext };

const INSTALLED_ZONE_KINDS = new Set(["server-ice", "server-root", "rig-program", "rig-hardware", "rig-resource"]);

/** The source card's counters: live while it's installed, otherwise as they were when it left play (see EffectContext.lastKnownCounters). */
function selfCounters(state: GameState, context: EffectContext): Counters | null {
  if (!context.selfId) return null;
  const card = state.cards[context.selfId];
  if (!card) return null;
  if (!INSTALLED_ZONE_KINDS.has(card.zone.kind) && context.lastKnownCounters) return context.lastKnownCounters;
  return card.counters;
}

function shuffleStack(state: GameState): GameState {
  const shuffled = shuffle(state.runner.stack, state.rng);
  return { ...state, rng: shuffled.state, runner: { ...state.runner, stack: shuffled.result } };
}

/** "a or b or c" → "a, b or c". */
function orList(words: readonly string[]): string {
  return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`;
}

/** One card a `chooseCards` pool would offer, as a noun phrase — for "why can't I play this?" (e.g. "an installed program or hardware"). */
export function describeCardPool(pool: CardPool): string {
  switch (pool.zone) {
    case "hq":
      return "another card in HQ";
    case "archives":
      return "a card in Archives";
    case "rdNonAgenda":
      return "a non-agenda card in R&D";
    case "installedRunner":
      return `an installed ${orList(pool.cardTypes ?? ["program", "hardware", "resource"])}`;
    case "installedCorp":
      return pool.excludeInstalledThisTurn ? "an installed card you didn't install this turn" : "an installed card";
    case "installedIce":
      return `${pool.excludeId ? "another" : "a"} ${pool.unrezzedOnly ? "unrezzed " : ""}piece of installed ice`;
    case "selfServer":
      return "another card in this server";
    case "hqOrArchives":
      return `${pool.cardTypes ? `an ${orList(pool.cardTypes)}` : "a card"} in HQ or Archives`;
  }
}

/** The cards a `chooseCards` pool offers right now. */
export function cardPool(state: GameState, pool: CardPool, context: EffectContext): InstanceId[] {
  switch (pool.zone) {
    case "hq":
      return state.corp.hq.filter((id) => id !== context.selfId);
    case "archives":
      return [...state.corp.archivesFaceUp, ...state.corp.archivesFaceDown];
    case "rdNonAgenda": {
      // Copies of the same card are interchangeable: offer each once.
      const seen = new Set<string>();
      return state.corp.rd.filter((id) => {
        const code = state.cards[id]!.code;
        if (getCard(code).typeCode === "agenda" || seen.has(code)) return false;
        seen.add(code);
        return true;
      });
    }
    case "installedRunner": {
      const rig = state.runner.rig;
      const types = pool.cardTypes ?? (["program", "hardware", "resource"] as const);
      return types.flatMap((t) => (t === "program" ? rig.programs : t === "hardware" ? rig.hardware : rig.resources));
    }
    case "installedCorp": {
      const installed = Object.values(state.corp.servers).flatMap((s) => [...s.ice, ...s.root]);
      return pool.excludeInstalledThisTurn ? installed.filter((id) => !state.cards[id]?.flags.installedThisTurn) : installed;
    }
    case "installedIce":
      return Object.values(state.corp.servers)
        .flatMap((s) => s.ice)
        .filter((id) => id !== pool.excludeId && (!pool.unrezzedOnly || !state.cards[id]!.rezzed));
    case "selfServer": {
      const zone = context.selfId ? state.cards[context.selfId]?.zone : undefined;
      if (!zone || (zone.kind !== "server-ice" && zone.kind !== "server-root")) return [];
      const server = state.corp.servers[zone.serverId];
      return server ? [...(pool.iceOnly ? [] : server.root), ...server.ice].filter((id) => id !== context.selfId) : [];
    }
    case "hqOrArchives": {
      const ids = [...state.corp.hq.filter((id) => id !== context.selfId), ...state.corp.archivesFaceUp, ...state.corp.archivesFaceDown];
      const types: readonly string[] | undefined = pool.cardTypes;
      return types ? ids.filter((id) => types.includes(getCard(state.cards[id]!.code).typeCode)) : ids;
    }
  }
}

/** A server as prompts name it: "HQ", "R&D", "Archives", "Remote 1". */
function serverName(serverId: ServerId): string {
  if (serverId === "hq") return "HQ";
  if (serverId === "rd") return "R&D";
  if (serverId === "archives") return "Archives";
  return `Remote ${Number(serverId.slice("remote-".length)) + 1}`;
}

/** Resolves a just-installed card's own on-install effect, if it has one, after the install's `events`. */
function resolveOnInstall(state: GameState, cardId: InstanceId, events: GameEvent[]): { state: GameState; events: GameEvent[] } {
  const onInstall = getCardScript(state.cards[cardId]!.code)?.onInstall;
  if (!onInstall) return { state, events };
  const result = resolveEffect(state, onInstall, { selfId: cardId });
  return { state: result.state, events: [...events, ...result.events] };
}

/** ", trashing programs to free 1 MU" for a program that fits only once installed programs are trashed (CR §8.5.6c). */
function makeRoomNote(state: GameState, code: CardCode): string {
  const shortfall = memoryShortfall(state, code);
  return shortfall > 0 ? `, trashing programs to free ${shortfall} MU` : "";
}

function iceLocation(state: GameState, iceId: InstanceId): { serverId: ServerId; index: number } | null {
  for (const [serverId, server] of Object.entries(state.corp.servers)) {
    const index = server.ice.indexOf(iceId);
    if (index !== -1) return { serverId: serverId as ServerId, index };
  }
  return null;
}

/** Swaps two installed pieces of ice, each taking the other's place (same server or not). */
function swapIce(state: GameState, a: InstanceId, b: InstanceId): GameState {
  const first = iceLocation(state, a);
  const second = iceLocation(state, b);
  if (!first || !second) return state;
  const servers = { ...state.corp.servers };
  if (first.serverId === second.serverId) {
    const ice = [...servers[first.serverId]!.ice];
    ice[first.index] = b;
    ice[second.index] = a;
    servers[first.serverId] = { ...servers[first.serverId]!, ice };
  } else {
    const iceA = [...servers[first.serverId]!.ice];
    const iceB = [...servers[second.serverId]!.ice];
    iceA[first.index] = b;
    iceB[second.index] = a;
    servers[first.serverId] = { ...servers[first.serverId]!, ice: iceA };
    servers[second.serverId] = { ...servers[second.serverId]!, ice: iceB };
  }
  return {
    ...state,
    corp: { ...state.corp, servers },
    cards: {
      ...state.cards,
      [a]: { ...state.cards[a]!, zone: { kind: "server-ice", serverId: second.serverId } },
      [b]: { ...state.cards[b]!, zone: { kind: "server-ice", serverId: first.serverId } },
    },
  };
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
 * whole grip is trashed and the Runner is flatlined immediately (spec §5.4)
 * — a continuous state check, not deferred to a phase boundary. Every
 * trashed card gets its own event, then a `damage` event sums it up for the
 * log: the kind and amount, the card that dealt it, and what was trashed
 * (none when the grip was already empty). The source's code rides along
 * because a trap accessed in a remote goes back to being unrezzed, and every
 * card that deals damage was visible to both players when it did.
 */
function dealDamage(
  state: GameState,
  amount: number,
  damageType: "net" | "meat",
  context: EffectContext
): { state: GameState; events: GameEvent[] } {
  if (amount <= 0) return { state, events: [] };
  const flatlined = amount > state.runner.grip.length;
  let current = state;
  const events: GameEvent[] = [];
  let remaining = [...state.runner.grip];
  const toTrash = Math.min(amount, remaining.length);
  const trashed: InstanceId[] = [];
  for (let i = 0; i < toTrash; i++) {
    const draw = nextInt(current.rng, remaining.length);
    current = { ...current, rng: draw.state };
    const cardId = remaining[draw.value]!;
    remaining = remaining.filter((id) => id !== cardId);
    current = moveCard(current, cardId, { kind: "heap" });
    events.push({ kind: "damage-trashed", cardId });
    trashed.push(cardId);
  }
  const source = context.selfId ? state.cards[context.selfId] : undefined;
  events.push({
    kind: "damage",
    damageType,
    amount,
    cardIds: trashed,
    ...(source ? { sourceId: source.id, sourceCode: source.code } : {}),
  });
  if (flatlined) {
    return { state: { ...current, winner: "corp" }, events: [...events, { kind: "flatlined", cause: "damage" }] };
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
  rezCostModifier?: number,
  runCredits?: number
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
    runCredits: runCredits ?? 0,
    breach: null,
    onSuccessEffect: onSuccess ?? null,
    onSuccessSelfId: onSuccessSelfId ?? null,
    stoleAgendaDuringRun: false,
    accessCount: 0,
    cannotStealOrTrashThisRun: false,
    subroutineResumeIndex: null,
    persistentTriggers: [],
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
      const virus = selfCounters(state, context)?.virus ?? 0;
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
    case "jackOut": {
      const ended = endRun(state, false);
      return { state: ended.state, events: [{ kind: "jacked-out" }, ...ended.events] };
    }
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
    case "payRunnerCredits": {
      // Offered only when affordable; like losing credits, never goes negative if that changed since.
      const amount = Math.min(effect.amount, runnerSpendableCredits(state));
      return {
        state: payRunnerCredits(state, amount),
        events: [{ kind: "paid-credits", side: "runner", amount }],
      };
    }
    case "netDamage":
      return dealDamage(state, effect.amount, "net", context);
    case "netDamageThenEndRunIfOddCost": {
      const result = dealDamage(state, effect.amount, "net", context);
      const trashedIds = result.events.filter((e) => e.kind === "damage-trashed").map((e) => e.cardId as InstanceId);
      const oddCostTrashed = trashedIds.some((id) => {
        const card = state.cards[id]; // read from the pre-damage state — the card is in the heap now
        if (!card) return false;
        const def = getCard(card.code);
        const cost = ("cost" in def ? def.cost : null) ?? 0;
        return cost > 0 && cost % 2 === 1;
      });
      if (!oddCostTrashed || result.state.winner !== null) return result;
      const ended = endRun(result.state, false);
      return { state: ended.state, events: [...result.events, ...ended.events] };
    }
    case "netDamagePerSelfAdvancementCounter": {
      const advancement = selfCounters(state, context)?.advancement ?? 0;
      return dealDamage(state, effect.base + advancement, "net", context);
    }
    case "meatDamage":
      return dealDamage(state, effect.amount, "meat", context);
    case "meatDamagePerSelfAdvancementCounter": {
      const advancement = selfCounters(state, context)?.advancement ?? 0;
      return dealDamage(state, effect.base + advancement, "meat", context);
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
      return { state: next, events: [{ kind: "max-hand-size-modified", side: effect.side, amount: effect.amount, sourceId: context.selfId }] };
    }
    case "modifyMaxMemoryUnits": {
      const next: GameState = {
        ...state,
        runner: { ...state.runner, memoryUnits: { ...state.runner.memoryUnits, available: state.runner.memoryUnits.available + effect.amount } },
      };
      return { state: next, events: [{ kind: "max-mu-modified", amount: effect.amount, sourceId: context.selfId }] };
    }
    case "shuffleRD": {
      const shuffled = shuffle(state.corp.rd, state.rng);
      return { state: { ...state, rng: shuffled.state, corp: { ...state.corp, rd: shuffled.result } }, events: [{ kind: "rd-shuffled" }] };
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
    case "applyCardAction": {
      const card = state.cards[effect.cardId];
      if (!card) return { state, events: [] };
      const action = effect.action;
      switch (action.kind) {
        case "trash": {
          const owner = ownerOfZone(card.zone);
          // A card the Runner never saw stays unseen in Archives: one from HQ or R&D, or an unrezzed installed one.
          const unseen = card.zone.kind === "hq" || card.zone.kind === "rd" || (INSTALLED_ZONE_KINDS.has(card.zone.kind) && !card.rezzed);
          const discard: ZoneRef = owner === "corp" ? { kind: "archives", faceup: !unseen } : { kind: "heap" };
          return {
            state: moveCard(state, effect.cardId, discard),
            events: [{ kind: "trashed", side: owner, cardId: effect.cardId, by: effect.side }],
          };
        }
        case "moveToRD":
          return { state: moveCard(state, effect.cardId, { kind: "rd" }), events: [{ kind: "moved-to-rd", cardId: effect.cardId }] };
        case "moveToHQ": {
          const events: GameEvent[] = action.reveal ? [{ kind: "revealed", cardId: effect.cardId, code: card.code }] : [];
          events.push({ kind: "moved-to-hq", cardId: effect.cardId });
          return { state: moveCard(state, effect.cardId, { kind: "hq" }), events };
        }
        case "advance": {
          const next = updateCard(state, effect.cardId, (c) => ({
            ...c,
            counters: { ...c.counters, advancement: c.counters.advancement + action.amount },
          }));
          return { state: next, events: [{ kind: "advanced", cardId: effect.cardId, previousAdvancementCount: card.counters.advancement }] };
        }
        case "rezIgnoringCost":
          return { state: updateCard(state, effect.cardId, (c) => ({ ...c, rezzed: true })), events: [{ kind: "rezzed", cardId: effect.cardId }] };
        case "chooseIceToSwapWith":
          return resolveEffect(
            state,
            {
              kind: "chooseCards",
              side: effect.side,
              pool: { zone: "installedIce", excludeId: effect.cardId },
              action: { kind: "swapIceWith", iceId: effect.cardId },
              count: 1,
              optional: true,
              text: "Choose the ice to swap it with",
            },
            context
          );
        case "swapIceWith":
          return { state: swapIce(state, action.iceId, effect.cardId), events: [{ kind: "ice-swapped", cardIds: [action.iceId, effect.cardId] }] };
        case "install": {
          const replaces = ["agenda", "asset"].includes(getCard(card.code).typeCode);
          const options = affordableCorpDestinations(state, card.code).map((destination) => {
            const cost = installCost(state, card.code, destination);
            const place = "newRemote" in destination ? "a new remote server" : serverName(destination.serverId);
            const replacing = replaces && "serverId" in destination && agendaOrAssetInRoot(state, destination.serverId) ? ", trashing its agenda or asset" : "";
            return {
              id: "newRemote" in destination ? "new-remote" : destination.serverId,
              label: `Install in ${place}${cost > 0 ? ` (${cost}c)` : ""}${replacing}`,
              effect: { kind: "applyCardAction" as const, cardId: effect.cardId, action: { kind: "installTo" as const, destination }, side: effect.side },
            };
          });
          if (options.length === 0) return { state, events: [] };
          if (options.length === 1) return resolveEffect(state, options[0]!.effect, context);
          // Not naming the card: the Runner sees this prompt too, and the card may be hidden from them.
          return resolveEffect(state, { kind: "choice", side: effect.side, options, text: "Choose where to install the card" }, context);
        }
        case "installTo": {
          // CR §8.5.6: the Corp may first trash cards already installed in
          // the server, and must trash the agenda or asset in a remote's root
          // to install another there. The card is placed before that choice,
          // so a remote emptied by it isn't destroyed and the table shows
          // where the card is going; the install cost and on-install effect
          // wait until the trashing is done (`finishCorpInstall`).
          const destination = action.destination;
          const replaced =
            "serverId" in destination && ["agenda", "asset"].includes(getCard(card.code).typeCode)
              ? agendaOrAssetInRoot(state, destination.serverId)
              : null;
          const placed = placeCorpCard(state, effect.cardId, destination);
          let next = placed.state;
          const events = [...placed.events];
          if (replaced) {
            const trashed = resolveEffect(next, { kind: "applyCardAction", cardId: replaced, action: { kind: "trash" }, side: effect.side });
            next = trashed.state;
            events.push(...trashed.events);
          }
          const installContext: EffectContext = {
            selfId: effect.cardId,
            ...(context.midSubroutineResolution ? { midSubroutineResolution: true } : {}),
          };
          // Only ice is offered, and only when installing ice: each piece trashed lowers the cost by 1.
          // Trashing anything else gains nothing, so no other install asks.
          const zone = next.cards[effect.cardId]!.zone;
          const iceHere: CardPool = { zone: "selfServer", iceOnly: true };
          const server = zone.kind === "server-ice" ? serverName(zone.serverId) : "the server";
          const chosen = resolveEffect(
            next,
            {
              kind: "chooseCards",
              side: effect.side,
              pool: iceHere,
              action: { kind: "trash" },
              count: zone.kind === "server-ice" ? cardPool(next, iceHere, installContext).length : 0,
              optional: true,
              text: `Installing ice on ${server}: you may trash ice already there first, for 1c less each`,
              afterwards: { kind: "finishCorpInstall" },
            },
            installContext
          );
          return { state: chosen.state, events: [...events, ...chosen.events] };
        }
        case "installIceInwardOfSelf": {
          // "Directly inward from this ice" is the source ice's own position; it moves one out.
          const self = context.selfId ? iceLocation(state, context.selfId) : null;
          if (!self || getCard(card.code).typeCode !== "ice") return { state, events: [] };
          const placed = placeCorpCard(state, effect.cardId, { serverId: self.serverId }, self.index);
          return resolveOnInstall(placed.state, effect.cardId, placed.events);
        }
      }
      break;
    }
    case "finishCorpInstall": {
      const card = context.selfId ? state.cards[context.selfId] : undefined;
      if (!card) return { state, events: [] };
      // Ice pays 1 for each other piece of ice protecting its server, counted after any trashing.
      const cost = card.zone.kind === "server-ice" ? state.corp.servers[card.zone.serverId]!.ice.length - 1 : 0;
      return resolveOnInstall(gainCredits(state, "corp", -cost), context.selfId!, []);
    }
    case "sequence": {
      let current = state;
      let stepContext = context;
      const events: GameEvent[] = [];
      for (const [i, step] of effect.effects.entries()) {
        // Remember the source card's counters while it's still installed,
        // for the steps after one that trashes it (Clearinghouse).
        const self = stepContext.selfId ? current.cards[stepContext.selfId] : undefined;
        if (self && INSTALLED_ZONE_KINDS.has(self.zone.kind)) stepContext = { ...stepContext, lastKnownCounters: self.counters };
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
      const host = state.cards[hostId];
      const next = updateCard(state, hostId, (c) => ({ ...c, rezzed: false }));
      // Rezzed ice was faceup to both players; its code keeps its name in the log once it's facedown again.
      return { state: next, events: [{ kind: "derezzed", cardId: hostId, sourceId: context.selfId, ...(host?.rezzed ? { code: host.code } : {}) }] };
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
      return dealDamage(state, state.corp.agendaPointsScoredThisTurn, "net", context);
    case "lockScoringThisTurn":
      return { state: { ...state, corp: { ...state.corp, cannotScoreThisTurn: true } }, events: [{ kind: "scoring-locked" }] };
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
                { id: "install", label: `Install ${title} (${cost}c)${makeRoomNote(state, card.code)}`, effect: { kind: "installStackCard", cardId: effect.cardId } },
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
    case "shuffleStack":
      return { state: shuffleStack(state), events: [] };
    case "runEffect": {
      let targets: ServerId[];
      if (typeof effect.servers === "object") {
        targets = [effect.servers.fixed];
      } else if (effect.servers === "any") {
        targets = Object.keys(state.corp.servers) as ServerId[];
      } else if (effect.servers === "hqOrRd") {
        targets = ["hq", "rd"];
      } else {
        targets = centralsNotRunThisTurn(state);
      }
      if (targets.length === 0) return { state, events: [] };
      const resolvedAccessBonus =
        effect.accessBonus === "selfVirusCounters" ? (context.selfId ? (state.cards[context.selfId]?.counters.virus ?? 0) : 0) : effect.accessBonus;
      if (targets.length === 1) {
        return startRunFromEffect(state, targets[0]!, resolvedAccessBonus, effect.onSuccess, context.selfId, effect.rezCostModifier, effect.runCredits);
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
          ...(effect.runCredits !== undefined ? { runCredits: effect.runCredits } : {}),
        },
      }));
      return resolveEffect(state, { kind: "choice", side: "runner", options, text: "Choose a server to run" }, context);
    }
    case "endRunUnlessRunnerPaysClicksOrCredits": {
      const options: { id: string; label: string; effect: Effect }[] = [];
      if (state.runner.clicks >= effect.clicks) {
        options.push({
          id: "pay-clicks",
          label: `Spend ${effect.clicks} click${effect.clicks === 1 ? "" : "s"}`,
          effect: { kind: "loseClicks", side: "runner", amount: effect.clicks },
        });
      }
      if (canPayRunnerCredits(state, effect.credits)) {
        options.push({ id: "pay-credits", label: `Pay ${effect.credits} credits`, effect: { kind: "payRunnerCredits", amount: effect.credits } });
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
              {
                kind: "chooseCards",
                side: "corp",
                pool: { zone: "hq" },
                action: { kind: "trash" },
                count: effect.trashCount,
                text: "Choose a card in HQ to trash",
                afterwards: { kind: "endTheRun" },
              },
            ],
          },
        });
      }
      // Without the Pay option there's nothing to decide, so the Corp isn't asked.
      if (options.length === 0) return { state, events: [] };
      options.push({ id: "decline", label: "Decline", effect: { kind: "sequence", effects: [] } });
      return resolveEffect(state, { kind: "choice", side: "corp", options }, context);
    }
    case "giveTagUnlessRunnerPays": {
      const options: { id: string; label: string; effect: Effect }[] = [];
      if (canPayRunnerCredits(state, effect.credits)) {
        options.push({ id: "pay", label: `Pay ${effect.credits} credits`, effect: { kind: "payRunnerCredits", amount: effect.credits } });
      }
      options.push({ id: "take-tag", label: `Take ${effect.tagAmount} tag`, effect: { kind: "giveTag", amount: effect.tagAmount } });
      return resolveEffect(state, { kind: "choice", side: "runner", options }, context);
    }
    case "gainCreditsEqualToEventAccessCount": {
      const amount = context.eventAccessCount ?? 0;
      return { state: gainCredits(state, effect.side, amount), events: [{ kind: "gained-credits", side: effect.side, amount }] };
    }
    case "preventStealAndTrashForRun": {
      if (!state.run) return { state, events: [] };
      return { state: { ...state, run: { ...state.run, cannotStealOrTrashThisRun: true } }, events: [] };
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
        options: effect.options.map((option) => ({ ...option, label: fill(option.label) })),
        min: 1,
        max: 1,
        source: context.selfId ?? null,
        resume: { context },
        ...(effect.text ? { text: fill(effect.text) } : {}),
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
  return { state, events: [] };
}
