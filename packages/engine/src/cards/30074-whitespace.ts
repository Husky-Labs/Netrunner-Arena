import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Whitespace (Code Gate). Printed text: "Subroutine The Runner loses 3
 * credits. Subroutine If the Runner has 6 credits or less, end the run."
 */
const whitespace: CardScript = {
  code: asCardCode("30074"),
  subroutines: [
    { text: "The Runner loses 3 credits.", effect: { kind: "loseCredits", side: "runner", amount: 3 } },
    {
      text: "If the Runner has 6 credits or less, end the run.",
      effect: { kind: "ifThen", condition: { kind: "runnerCreditsAtMost", amount: 6 }, then: { kind: "endTheRun" } },
    },
  ],
};

export default whitespace;
