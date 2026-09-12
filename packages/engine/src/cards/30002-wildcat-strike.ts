import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Wildcat Strike (Event). Printed text: "Resolve 1 of the following of the
 * Corp's choice: Gain 6 credits. / Draw 4 cards." A genuine Corp decision
 * between qualitatively different outcomes — not a "which of several
 * symmetric targets" spot, so it uses the real `choice` effect (spec §6.6)
 * rather than the random-pick stopgaps used elsewhere. The Corp only picks;
 * "you" in the printed text is the Runner, who gains the credits or cards.
 */
const wildcatStrike: CardScript = {
  code: asCardCode("30002"),
  onPlay: {
    kind: "choice",
    side: "corp",
    options: [
      { id: "credits", label: "Runner gains 6 credits", effect: { kind: "gainCredits", side: "runner", amount: 6 } },
      { id: "draw", label: "Runner draws 4 cards", effect: { kind: "drawCards", side: "runner", amount: 4 } },
    ],
  },
};

export default wildcatStrike;
