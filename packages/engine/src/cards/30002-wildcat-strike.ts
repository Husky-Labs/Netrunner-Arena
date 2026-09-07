import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Wildcat Strike (Event). Printed text: "Resolve 1 of the following of the
 * Corp's choice: Gain 6 credits. / Draw 4 cards." A genuine Corp decision
 * between qualitatively different outcomes — not a "which of several
 * symmetric targets" spot, so it uses the real `choice` effect (spec §6.6)
 * rather than the random-pick stopgaps used elsewhere.
 */
const wildcatStrike: CardScript = {
  code: asCardCode("30002"),
  onPlay: {
    kind: "choice",
    side: "corp",
    options: [
      { id: "credits", label: "Gain 6 credits", effect: { kind: "gainCredits", side: "corp", amount: 6 } },
      { id: "draw", label: "Draw 4 cards", effect: { kind: "drawCards", side: "corp", amount: 4 } },
    ],
  },
};

export default wildcatStrike;
