import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Creative Commission (Event). Printed text: "Gain 5 credits. If you have any click remaining, lose click." */
const creativeCommission: CardScript = {
  code: asCardCode("30020"),
  onPlay: {
    kind: "sequence",
    effects: [
      { kind: "gainCredits", side: "runner", amount: 5 },
      {
        kind: "ifThen",
        condition: { kind: "clicksRemaining", side: "runner", atLeast: 1 },
        then: { kind: "loseClicks", side: "runner", amount: 1 },
      },
    ],
  },
};

export default creativeCommission;
