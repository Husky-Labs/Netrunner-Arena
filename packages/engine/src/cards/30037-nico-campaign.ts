import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Nico Campaign (Asset). Printed text: "When you rez this asset, load 9
 * credits onto it. When it is empty, trash it and draw 1 card. When your
 * turn begins, take 3 credits from this asset."
 */
const nicoCampaign: CardScript = {
  code: asCardCode("30037"),
  triggers: [
    { window: "rezzed", matchEvent: { cardId: "$self" }, effect: { kind: "loadCreditsToSelf", amount: 9 } },
    {
      window: "turn-begins",
      side: "corp",
      matchEvent: { side: "corp" },
      effect: {
        kind: "sequence",
        effects: [
          { kind: "takeCreditsFromSelf", side: "corp", amount: 3 },
          {
            kind: "ifThen",
            condition: { kind: "selfCreditCounterAtMost", amount: 0 },
            then: { kind: "sequence", effects: [{ kind: "trashSelf" }, { kind: "drawCards", side: "corp", amount: 1 }] },
          },
        ],
      },
    },
  ],
};

export default nicoCampaign;
