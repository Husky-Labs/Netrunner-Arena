import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Sprint (Operation). Printed text: "Draw 3 cards. Shuffle 2 cards from HQ
 * into R&D." Which cards get shuffled back is a real Corp choice; this
 * picks randomly (see docs/RULES_QUESTIONS.md).
 */
const sprint: CardScript = {
  code: asCardCode("30041"),
  onPlay: {
    kind: "sequence",
    effects: [
      { kind: "drawCards", side: "corp", amount: 3 },
      { kind: "shuffleRandomFromHQIntoRD", count: 2 },
    ],
  },
};

export default sprint;
