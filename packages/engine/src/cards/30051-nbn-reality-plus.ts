import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * NBN: Reality Plus (Identity). Printed text: "The first time each turn the
 * Runner takes a tag, gain 2 credits or draw 2 cards." The Corp chooses.
 */
const nbnRealityPlus: CardScript = {
  code: asCardCode("30051"),
  triggers: [
    {
      window: "tagged",
      side: "corp",
      once: "turn",
      effect: {
        kind: "choice",
        side: "corp",
        options: [
          { id: "credits", label: "Gain 2 credits", effect: { kind: "gainCredits", side: "corp", amount: 2 } },
          { id: "draw", label: "Draw 2 cards", effect: { kind: "drawCards", side: "corp", amount: 2 } },
        ],
      },
    },
  ],
};

export default nbnRealityPlus;
