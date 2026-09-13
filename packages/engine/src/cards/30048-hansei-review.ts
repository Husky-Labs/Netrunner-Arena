import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Hansei Review (Operation). Printed text: "Gain 10 credits. If there are
 * any cards in HQ, trash 1 of them." The Corp chooses the card. Effects
 * resolve before the source card itself moves to Archives (CR §8.6.1), so
 * Hansei Review is still in HQ while it resolves, but it isn't one of the
 * options. The trashed card goes to Archives facedown, like any card
 * leaving HQ unseen.
 */
const hanseiReview: CardScript = {
  code: asCardCode("30048"),
  onPlay: {
    kind: "sequence",
    effects: [
      { kind: "gainCredits", side: "corp", amount: 10 },
      {
        kind: "chooseCards",
        side: "corp",
        pool: { zone: "hq" },
        action: { kind: "trash" },
        count: 1,
        text: "Hansei Review: choose a card in HQ to trash",
      },
    ],
  },
};

export default hanseiReview;
