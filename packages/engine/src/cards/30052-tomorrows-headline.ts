import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Tomorrow's Headline (Agenda). Printed text: "When this agenda is scored
 * or stolen, give the Runner 1 tag." No `side` filter: once stolen, the
 * card lives in the Runner's score area, so the trigger is found while
 * iterating the Runner's active cards instead of the Corp's — the
 * `matchEvent: { cardId: "$self" }` check is what actually identifies it.
 */
const tomorrowsHeadline: CardScript = {
  code: asCardCode("30052"),
  triggers: [
    { window: "scored", matchEvent: { cardId: "$self" }, effect: { kind: "giveTag", amount: 1 } },
    { window: "stolen", matchEvent: { cardId: "$self" }, effect: { kind: "giveTag", amount: 1 } },
  ],
};

export default tomorrowsHeadline;
