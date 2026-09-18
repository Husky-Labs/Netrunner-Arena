import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Anoetic Void (Upgrade, cost 0, trash 1). Printed text: "Whenever the Runner approaches this server, you may pay 2 credit and trash 2 cards from HQ. If you do, end the run." Fires once the Runner is past all of the server's ice. */
const anoeticVoid: CardScript = {
  code: asCardCode("30050"),
  triggers: [
    {
      window: "approached-server",
      effect: {
        kind: "ifThen",
        // Only asked when the Corp can pay both parts of the cost.
        condition: {
          kind: "all",
          conditions: [{ kind: "selfServerIsRunTarget" }, { kind: "corpCreditsAtLeast", amount: 2 }, { kind: "hqCardsAtLeast", amount: 2 }],
        },
        then: {
          kind: "choice",
          side: "corp",
          options: [
            {
              id: "pay",
              label: "Pay 2c, trash 2 from HQ, end the run",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "loseCredits", side: "corp", amount: 2 },
                  {
                    kind: "chooseCards",
                    side: "corp",
                    pool: { zone: "hq" },
                    action: { kind: "trash" },
                    count: 2,
                    text: "Choose a card in HQ to trash",
                    afterwards: { kind: "endTheRun" },
                  },
                ],
              },
            },
            { id: "decline", label: "Decline", effect: { kind: "sequence", effects: [] } },
          ],
        },
      },
    },
  ],
};

export default anoeticVoid;
