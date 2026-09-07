import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Offworld Office (Agenda). Printed text: "When you score this agenda, gain 7 credits." */
const offworldOffice: CardScript = {
  code: asCardCode("30067"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      matchEvent: { cardId: "$self" },
      effect: { kind: "gainCredits", side: "corp", amount: 7 },
    },
  ],
};

export default offworldOffice;
