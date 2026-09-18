import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Public Trail (Operation - Gray Ops, cost 4). Printed text: "Play only if the Runner made a successful run during their last turn. Give the Runner 1 tag unless they pay 8 credit." */
const publicTrail: CardScript = {
  code: asCardCode("30057"),
  playCondition: { kind: "madeSuccessfulRunLastTurn" },
  onPlay: {
    kind: "choice",
    side: "runner",
    options: [
      { id: "pay", label: "Pay 8 credits", effect: { kind: "payRunnerCredits", amount: 8 }, availableWhen: { kind: "runnerCanPayCredits", amount: 8 } },
      { id: "take-tag", label: "Take 1 tag", effect: { kind: "giveTag", amount: 1 } },
    ],
  },
};

export default publicTrail;
