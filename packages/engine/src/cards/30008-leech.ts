import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Leech (Virus program). Printed text: "Whenever you make a successful run
 * on a central server, place 1 virus counter on this program. Hosted virus
 * counter: The ice you are encountering gets -1 strength for the remainder
 * of this encounter." ("Hosted" here means counters hosted on Leech itself
 * — Leech is not a Trojan and is not installed on ice.)
 */
const leech: CardScript = {
  code: asCardCode("30008"),
  triggers: [
    {
      window: "run-complete",
      matchEvent: { successful: true, serverId: ["hq", "rd", "archives"] },
      effect: { kind: "addVirusCounterToSelf", amount: 1 },
    },
  ],
  pumpAbilities: [{ cost: { virusCounters: 1 }, strengthBoost: -1, target: "encounteredIce" }],
};

export default leech;
