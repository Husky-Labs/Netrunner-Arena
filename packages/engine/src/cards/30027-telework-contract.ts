import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Telework Contract (Resource). Printed text: "When you install this
 * resource, load 9 credits onto it. When it is empty, trash it. Once per
 * turn -> click: Take 3 credits from this resource."
 */
const teleworkContract: CardScript = {
  code: asCardCode("30027"),
  onInstall: { kind: "loadCreditsToSelf", amount: 9 },
  abilities: [
    {
      cost: { clicks: 1 },
      text: "Take 3 credits from here",
      once: "turn",
      effect: {
        kind: "sequence",
        effects: [
          { kind: "takeCreditsFromSelf", side: "runner", amount: 3 },
          { kind: "ifThen", condition: { kind: "selfCreditCounterAtMost", amount: 0 }, then: { kind: "trashSelf" } },
        ],
      },
    },
  ],
};

export default teleworkContract;
