import { getCard } from "@netrunner/data";
import { getCardScript } from "../cards/registry.js";
import type { Effect } from "../effects/types.js";
import type { ServerId } from "../state/ids.js";
import type { PlayerView } from "../state/view.js";

/** Damage one subroutine deals when it fires, counting the ice's advancement where that adds to it. Only damage the subroutine itself deals (not inside a choice) is counted. */
function subroutineDamage(effect: Effect, advancement: number): number {
  if (effect.kind === "netDamage" || effect.kind === "meatDamage") return effect.amount;
  if (effect.kind === "netDamagePerSelfAdvancementCounter") return effect.base + advancement;
  return 0;
}

/**
 * The damage the rezzed ice protecting `serverId` could deal if nothing were
 * broken, read from `view` (rezzed ice and its counters are public, so either
 * side's view gives the same answer). Unrezzed ice counts for nothing: its
 * subroutines aren't known. With `exceptBreakable`, ice one of the Runner's
 * icebreakers could break is left out — the lethal-run warning's reading.
 */
export function knownIceDamage(view: PlayerView, serverId: ServerId, options: { exceptBreakable?: boolean } = {}): number {
  const server = view.corp.servers[serverId];
  if (!server) return 0;
  const breakerFilters = options.exceptBreakable
    ? view.runner.rig.programs.flatMap((id) => {
        const code = view.cards[id]?.code;
        const abilities = code ? (getCardScript(code)?.breakAbilities ?? []) : [];
        return abilities.filter((ability) => !ability.selfBreak && !ability.requiresHostedOnCurrentIce).map((ability) => ability.subtypeFilter ?? null);
      })
    : [];
  let total = 0;
  for (const iceId of server.ice) {
    const card = view.cards[iceId];
    if (!card?.rezzed || !card.code) continue;
    const subtypes = getCard(card.code).subtypes;
    if (breakerFilters.some((filter) => filter === null || filter.some((subtype) => subtypes.includes(subtype)))) continue;
    for (const sub of getCardScript(card.code)?.subroutines ?? []) total += subroutineDamage(sub.effect, card.counters.advancement);
  }
  return total;
}
