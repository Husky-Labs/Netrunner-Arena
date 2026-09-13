import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Sprint (Operation). Printed text: "Draw 3 cards. Shuffle 2 cards from HQ
 * into R&D." The Corp chooses the 2 cards (Sprint itself, still in HQ while
 * it resolves, isn't one of the options).
 */
const sprint: CardScript = {
  code: asCardCode("30041"),
  onPlay: {
    kind: "sequence",
    effects: [
      { kind: "drawCards", side: "corp", amount: 3 },
      {
        kind: "chooseCards",
        side: "corp",
        pool: { zone: "hq" },
        action: { kind: "moveToRD" },
        count: 2,
        text: "Sprint: choose a card from HQ to shuffle into R&D",
        afterwards: { kind: "shuffleRD" },
      },
    ],
  },
};

export default sprint;
