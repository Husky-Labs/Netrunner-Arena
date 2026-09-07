import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** VRcation (Event). Printed text: "Draw 4 cards. If you have any click remaining, lose click." */
const vrcation: CardScript = {
  code: asCardCode("30021"),
  onPlay: {
    kind: "sequence",
    effects: [
      { kind: "drawCards", side: "runner", amount: 4 },
      {
        kind: "ifThen",
        condition: { kind: "clicksRemaining", side: "runner", atLeast: 1 },
        then: { kind: "loseClicks", side: "runner", amount: 1 },
      },
    ],
  },
};

export default vrcation;
