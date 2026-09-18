import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Pennyshaver (Hardware - Console). Printed text: "+1 mu Whenever you make
 * a successful run, place 1 credit on this hardware. click: Place 1 credit
 * on this hardware, then take all credits from it." ("Limit 1 console per
 * player" is a deckbuilding constraint, not modeled here.)
 */
const pennyshaver: CardScript = {
  code: asCardCode("30014"),
  onInstall: { kind: "modifyMaxMemoryUnits", amount: 1 },
  triggers: [{ window: "run-complete", matchEvent: { successful: true }, effect: { kind: "loadCreditsToSelf", amount: 1 } }],
  abilities: [
    {
      cost: { clicks: 1 },
      text: "Place 1 credit here, then take all credits from here",
      effect: {
        kind: "sequence",
        effects: [
          { kind: "loadCreditsToSelf", amount: 1 },
          { kind: "takeAllCreditsFromSelf", side: "runner" },
        ],
      },
    },
  ],
};

export default pennyshaver;
