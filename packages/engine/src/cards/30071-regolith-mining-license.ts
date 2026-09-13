import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Regolith Mining License (Asset). Printed text: "When you rez this asset,
 * load 15 credits onto it. When it is empty, trash it. click: Take 3
 * credits from this asset."
 */
const regolithMiningLicense: CardScript = {
  code: asCardCode("30071"),
  triggers: [{ window: "rezzed", matchEvent: { cardId: "$self" }, effect: { kind: "loadCreditsToSelf", amount: 15 } }],
  abilities: [
    {
      cost: { clicks: 1 },
      text: "Take 3 credits from here",
      effect: {
        kind: "sequence",
        effects: [
          { kind: "takeCreditsFromSelf", side: "corp", amount: 3 },
          { kind: "ifThen", condition: { kind: "selfCreditCounterAtMost", amount: 0 }, then: { kind: "trashSelf" } },
        ],
      },
    },
  ],
};

export default regolithMiningLicense;
