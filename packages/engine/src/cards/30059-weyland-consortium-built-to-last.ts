import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Weyland Consortium: Built to Last (Identity). Printed text: "Whenever you
 * advance a card, gain 2 credits if it had no advancement counters."
 * `matchEvent: { previousAdvancementCount: 0 }` checks the count from
 * *before* this advance (carried on the "advanced" event by misc.ts's
 * applyAdvance), not the post-advance count of 1.
 */
const weylandBuiltToLast: CardScript = {
  code: asCardCode("30059"),
  triggers: [
    {
      window: "advanced",
      side: "corp",
      matchEvent: { previousAdvancementCount: 0 },
      effect: { kind: "gainCredits", side: "corp", amount: 2 },
    },
  ],
};

export default weylandBuiltToLast;
