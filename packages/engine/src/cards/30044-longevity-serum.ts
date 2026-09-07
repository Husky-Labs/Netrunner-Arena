import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Longevity Serum (Agenda). Printed text: "When you score this agenda,
 * trash any number of cards from HQ. Shuffle up to 3 cards from Archives
 * into R&D."
 *
 * "Trash any number of cards from HQ" is a real quantity-and-identity
 * choice with no clear "always beneficial" default (unlike the "may
 * [costless, beneficial]" pattern elsewhere) — trashing your own useful
 * cards is not obviously correct. Simplified to trashing 0, the most
 * conservative reading (never forces a choice the real Corp might not
 * want; see docs/RULES_QUESTIONS.md). The Archives-into-R&D shuffle is
 * fully implemented (random selection among Archives cards).
 */
const longevitySerum: CardScript = {
  code: asCardCode("30044"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      matchEvent: { cardId: "$self" },
      effect: { kind: "shuffleRandomFromArchivesIntoRD", count: 3 },
    },
  ],
};

export default longevitySerum;
