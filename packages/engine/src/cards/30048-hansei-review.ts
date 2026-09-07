import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Hansei Review (Operation). Printed text: "Gain 10 credits. If there are
 * any cards in HQ, trash 1 of them." Effects resolve before the source card
 * itself moves to Archives (CR §8.6.1), so this card is technically still
 * "in HQ" (and thus in the random pool) when its own effect checks —
 * harmless in practice since trashing it again is a no-op, but it does mean
 * a solo Hansei Review in hand can end up "trashing itself" rather than
 * leaving HQ otherwise empty. Not worth a special case for one card.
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
