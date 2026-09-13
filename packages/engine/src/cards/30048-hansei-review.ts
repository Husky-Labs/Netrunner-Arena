import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Hansei Review (Operation). Printed text: "Gain 10 credits. If there are
 * any cards in HQ, trash 1 of them." Effects resolve before the source card
 * itself moves to Archives (CR §8.6.1), so Hansei Review is still in HQ
 * while it resolves; `trashRandomFromHQ` never picks the card resolving it.
 * The trashed card goes to Archives facedown, like any card leaving HQ
 * unseen. Which card is still random (see docs/RULES_QUESTIONS.md).
 */
const hanseiReview: CardScript = {
  code: asCardCode("30048"),
  onPlay: {
    kind: "sequence",
    effects: [
      { kind: "gainCredits", side: "corp", amount: 10 },
      { kind: "ifThen", condition: { kind: "hqNonEmpty" }, then: { kind: "trashRandomFromHQ", count: 1 } },
    ],
  },
};

export default hanseiReview;
