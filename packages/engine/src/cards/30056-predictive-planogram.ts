import { asCardCode } from "@netrunner/data";
import type { CardScript, Effect } from "./types.js";

const gainCredits: Effect = { kind: "gainCredits", side: "corp", amount: 3 };
const drawCards: Effect = { kind: "drawCards", side: "corp", amount: 3 };

/**
 * Predictive Planogram (Operation). Printed text: "Resolve 1 of the
 * following. If the Runner is tagged, you may resolve both instead. * Gain
 * 3 credits. * Draw 3 cards." The Corp chooses; resolving both is offered
 * only while the Runner is tagged.
 */
const predictivePlanogram: CardScript = {
  code: asCardCode("30056"),
  onPlay: {
    kind: "ifThen",
    condition: { kind: "runnerTagged" },
    then: {
      kind: "choice",
      side: "corp",
      options: [
        { id: "both", label: "Gain 3 credits and draw 3 cards", effect: { kind: "sequence", effects: [gainCredits, drawCards] } },
        { id: "credits", label: "Gain 3 credits", effect: gainCredits },
        { id: "draw", label: "Draw 3 cards", effect: drawCards },
      ],
    },
    else: {
      kind: "choice",
      side: "corp",
      options: [
        { id: "credits", label: "Gain 3 credits", effect: gainCredits },
        { id: "draw", label: "Draw 3 cards", effect: drawCards },
      ],
    },
  },
};

export default predictivePlanogram;
