import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** A count no hand or Archives reaches: "any number" is really "until Done". */
const ANY_NUMBER = 99;

/**
 * Longevity Serum (Agenda). Printed text: "When you score this agenda,
 * trash any number of cards from HQ. Shuffle up to 3 cards from Archives
 * into R&D."
 *
 * The Corp chooses cards from HQ to trash until they're done, then up to 3
 * cards from Archives (including any just trashed) to shuffle into R&D.
 */
const longevitySerum: CardScript = {
  code: asCardCode("30044"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      matchEvent: { cardId: "$self" },
      effect: {
        kind: "chooseCards",
        side: "corp",
        pool: { zone: "hq" },
        action: { kind: "trash" },
        count: ANY_NUMBER,
        optional: true,
        text: "Longevity Serum: trash any number of cards from HQ",
        afterwards: {
          kind: "chooseCards",
          side: "corp",
          pool: { zone: "archives" },
          action: { kind: "moveToRD" },
          count: 3,
          optional: true,
          text: "Longevity Serum: shuffle up to 3 cards from Archives into R&D",
          afterwards: { kind: "shuffleRD" },
        },
      },
    },
  ],
};

export default longevitySerum;
