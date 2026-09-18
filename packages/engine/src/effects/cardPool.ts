import { getCard } from "@netrunner/data";
import type { GameState } from "../state/game.js";
import type { InstanceId } from "../state/ids.js";
import type { EffectContext } from "./conditions.js";
import type { CardPool } from "./types.js";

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
