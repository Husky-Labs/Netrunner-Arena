import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Funhouse (Code Gate). Printed text: "When the Runner encounters this ice, end the run unless the Runner takes 1 tag. Subroutine Give the Runner 1 tag unless they pay 4 credit." */
const funhouse: CardScript = {
  code: asCardCode("30054"),
  triggers: [
    {
      window: "encountered",
      matchEvent: { iceId: "$self" },
      effect: {
        kind: "choice",
        side: "runner",
        options: [
          { id: "take-tag", label: "Take 1 tag", effect: { kind: "giveTag", amount: 1 } },
          { id: "decline", label: "End the run", effect: { kind: "endTheRun" } },
        ],
      },
    },
  ],
  subroutines: [
    {
      text: "Give the Runner 1 tag unless they pay 4 credit.",
      effect: {
        kind: "choice",
        side: "runner",
        options: [
          { id: "pay", label: "Pay 4 credits", effect: { kind: "payRunnerCredits", amount: 4 }, availableWhen: { kind: "runnerCanPayCredits", amount: 4 } },
          { id: "take-tag", label: "Take 1 tag", effect: { kind: "giveTag", amount: 1 } },
        ],
      },
    },
  ],
};

export default funhouse;
