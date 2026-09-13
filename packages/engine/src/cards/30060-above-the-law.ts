import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Above the Law (Agenda). Printed text: "When you score this agenda, you
 * may trash 1 installed resource." The Corp chooses the resource, or
 * declines.
 */
const aboveTheLaw: CardScript = {
  code: asCardCode("30060"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      matchEvent: { cardId: "$self" },
      effect: {
        kind: "chooseCards",
        side: "corp",
        pool: { zone: "installedRunner", cardTypes: ["resource"] },
        action: { kind: "trash" },
        count: 1,
        optional: true,
        text: "Above the Law: you may trash 1 installed resource",
      },
    },
  ],
};

export default aboveTheLaw;
