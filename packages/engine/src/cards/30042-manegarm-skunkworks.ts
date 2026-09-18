import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Manegarm Skunkworks (Upgrade, cost 2, trash 3). Printed text: "Whenever the Runner approaches this server, end the run unless they either spend [click][click] or pay 5 credit." Fires once the Runner is past all of the server's ice. */
const manegarmSkunkworks: CardScript = {
  code: asCardCode("30042"),
  triggers: [
    {
      window: "approached-server",
      effect: {
        kind: "ifThen",
        condition: { kind: "selfServerIsRunTarget" },
        then: {
          kind: "choice",
          side: "runner",
          options: [
            {
              id: "pay-clicks",
              label: "Spend 2 clicks",
              effect: { kind: "loseClicks", side: "runner", amount: 2 },
              availableWhen: { kind: "clicksRemaining", side: "runner", atLeast: 2 },
            },
            {
              id: "pay-credits",
              label: "Pay 5 credits",
              effect: { kind: "payRunnerCredits", amount: 5 },
              availableWhen: { kind: "runnerCanPayCredits", amount: 5 },
            },
            { id: "decline", label: "End the run", effect: { kind: "endTheRun" } },
          ],
        },
      },
    },
  ],
};

export default manegarmSkunkworks;
