import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Smartware Distributor (Resource). Printed text: "click: Place 3 credits
 * on this resource. When your turn begins, take 1 credit from this
 * resource." No "when empty, trash it" clause on this one.
 */
const smartwareDistributor: CardScript = {
  code: asCardCode("30033"),
  abilities: [{ cost: { clicks: 1 }, text: "Place 3 credits here", effect: { kind: "loadCreditsToSelf", amount: 3 } }],
  triggers: [
    { window: "turn-begins", side: "runner", matchEvent: { side: "runner" }, effect: { kind: "takeCreditsFromSelf", side: "runner", amount: 1 } },
  ],
};

export default smartwareDistributor;
