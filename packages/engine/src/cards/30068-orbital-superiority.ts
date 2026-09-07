import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Orbital Superiority (Agenda). Printed text: "When you score this agenda,
 * if the Runner is tagged, do 4 meat damage; otherwise, give the Runner 1 tag."
 */
const orbitalSuperiority: CardScript = {
  code: asCardCode("30068"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      matchEvent: { cardId: "$self" },
      effect: {
        kind: "ifThen",
        condition: { kind: "runnerTagged" },
        then: { kind: "meatDamage", amount: 4 },
        else: { kind: "giveTag", amount: 1 },
      },
    },
  ],
};

export default orbitalSuperiority;
