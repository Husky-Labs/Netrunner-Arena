import { getCard } from "@netrunner/data";
import { gainCredits } from "../actions/costs.js";
import { drawForCorp, drawForRunner } from "../actions/draw.js";
import { affordableCorpDestinations, agendaOrAssetInRoot, installCost, placeCorpCard } from "../actions/installRules.js";
import type { GameEvent } from "../actions/types.js";
import { getCardScript } from "../cards/registry.js";
import { ownerOfZone, type ZoneRef } from "../state/card.js";
import type { GameState } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import { isInstalledZone, moveCard, updateCard } from "../state/zones.js";
import { shuffle } from "../util/rng.js";
import { cardPool } from "./cardPool.js";
import type { EffectContext } from "./conditions.js";
import { resolveEffect } from "./resolve.js";
import type { CardPool, Effect } from "./types.js";

/** A server as prompts name it: "HQ", "R&D", "Archives", "Remote 1". */
function serverName(serverId: ServerId): string {
  if (serverId === "hq") return "HQ";
  if (serverId === "rd") return "R&D";
  if (serverId === "archives") return "Archives";
  return `Remote ${Number(serverId.slice("remote-".length)) + 1}`;
}

/** Resolves a just-installed card's own on-install effect, if it has one, after the install's `events`. */
export function resolveOnInstall(state: GameState, cardId: InstanceId, events: GameEvent[]): { state: GameState; events: GameEvent[] } {
  const onInstall = getCardScript(state.cards[cardId]!.code)?.onInstall;
  if (!onInstall) return { state, events };
  const result = resolveEffect(state, onInstall, { selfId: cardId });
  return { state: result.state, events: [...events, ...result.events] };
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

type Handled = Extract<Effect, { kind: "drawCards" | "shuffleRD" | "applyCardAction" | "finishCorpInstall" | "derezHostIce" | "trashSelf" }>;

/** Cards moving and changing: draws, a `CardAction` on a chosen card (trash, rez, advance, move, swap, Corp installs), derezzing and trashing. */
export function resolveCardEffect(state: GameState, effect: Handled, context: EffectContext): { state: GameState; events: GameEvent[] } {
  switch (effect.kind) {
    case "drawCards":
      return effect.side === "corp" ? drawForCorp(state, effect.amount) : drawForRunner(state, effect.amount);
    case "shuffleRD": {
      const shuffled = shuffle(state.corp.rd, state.rng);
      return { state: { ...state, rng: shuffled.state, corp: { ...state.corp, rd: shuffled.result } }, events: [{ kind: "rd-shuffled" }] };
    }
    case "applyCardAction": {
      const card = state.cards[effect.cardId];
      if (!card) return { state, events: [] };
      const action = effect.action;
      switch (action.kind) {
        case "trash": {
          const owner = ownerOfZone(card.zone);
          // A card the Runner never saw stays unseen in Archives: one from HQ or R&D, or an unrezzed installed one.
          const unseen = card.zone.kind === "hq" || card.zone.kind === "rd" || (isInstalledZone(card.zone) && !card.rezzed);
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
            "serverId" in destination && ["agenda", "asset"].includes(getCard(card.code).typeCode) ? agendaOrAssetInRoot(state, destination.serverId) : null;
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
    case "derezHostIce": {
      const hostId = context.selfId ? state.cards[context.selfId]?.hostedOn : null;
      if (!hostId) return { state, events: [] };
      const host = state.cards[hostId];
      const next = updateCard(state, hostId, (c) => ({ ...c, rezzed: false }));
      // Rezzed ice was faceup to both players; its code keeps its name in the log once it's facedown again.
      return { state: next, events: [{ kind: "derezzed", cardId: hostId, sourceId: context.selfId, ...(host?.rezzed ? { code: host.code } : {}) }] };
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
