import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Red Team (Resource - Job). Printed text: "When you install this
 * resource, load 12 credits onto it. When it is empty, trash it. Click:
 * Run a central server you have not run this turn. If successful, take 3
 * credits from this resource."
 */
const redTeam: CardScript = {
  code: asCardCode("30018"),
  onInstall: { kind: "loadCreditsToSelf", amount: 12 },
  abilities: [
    {
      cost: { clicks: 1 },
      text: "Run a central server you haven't run this turn; if successful, take 3 credits from here",
      usableWhen: { condition: { kind: "centralServerNotRunThisTurn" }, reason: "You've already run every central server this turn" },
      effect: {
        kind: "runEffect",
        servers: "centralNotRunThisTurn",
        onSuccess: {
          kind: "sequence",
          effects: [
            { kind: "takeCreditsFromSelf", side: "runner", amount: 3 },
            { kind: "ifThen", condition: { kind: "selfCreditCounterAtMost", amount: 0 }, then: { kind: "trashSelf" } },
          ],
        },
      },
    },
  ],
};

export default redTeam;
