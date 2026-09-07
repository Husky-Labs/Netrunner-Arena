import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Pennyshaver (Hardware - Console). Printed text: "+1 mu Whenever you make
 * a successful run, place 1 credit on this hardware. click: Place 1 credit
 * on this hardware, then take all credits from it." (The "+1 mu" and
 * "Limit 1 console per player" are handled by the memory-cost/install
 * system and deckbuilding respectively, not this script.)
 */
const pennyshaver: CardScript = {
  code: asCardCode("30014"),
  triggers: [{ window: "run-complete", matchEvent: { successful: true }, effect: { kind: "loadCreditsToSelf", amount: 1 } }],
  abilities: [
    {
      cost: { clicks: 1 },
      effect: { kind: "sequence", effects: [{ kind: "loadCreditsToSelf", amount: 1 }, { kind: "takeAllCreditsFromSelf", side: "runner" }] },
    },
  ],
};

export default pennyshaver;
