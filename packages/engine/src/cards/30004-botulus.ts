import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Botulus (Virus - Trojan program). Printed text: "Install only on a piece
 * of ice. (If the host ice is uninstalled, this program is trashed.) When
 * you install this program and when your turn begins, place 1 virus
 * counter on this program. Hosted virus counter: Break 1 subroutine on
 * host ice."
 *
 * The parenthetical (cascading trash when the host is uninstalled) is
 * handled generically by state/zones.ts's `moveCard` for every Trojan, not
 * scripted per-card. The break ability costs a virus counter instead of
 * credits and skips the normal strength gate (`requiresHostedOnCurrentIce`)
 * — see cards/types.ts's BreakAbility.
 */
const botulus: CardScript = {
  code: asCardCode("30004"),
  onInstall: { kind: "addVirusCounterToSelf", amount: 1 },
  triggers: [{ window: "turn-begins", matchEvent: { side: "runner" }, effect: { kind: "addVirusCounterToSelf", amount: 1 } }],
  breakAbilities: [{ cost: { virusCounters: 1 }, maxSubs: 1, requiresHostedOnCurrentIce: true }],
};

export default botulus;
