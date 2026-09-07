import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Above the Law (Agenda). Printed text: "When you score this agenda, you
 * may trash 1 installed resource." Always trashes one if any exist (see
 * docs/RULES_QUESTIONS.md — costless "you may" always happens); if the
 * Runner has more than one resource installed, which one is picked at
 * random rather than chosen (same doc — target selection is a known gap).
 */
const aboveTheLaw: CardScript = {
  code: asCardCode("30060"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      matchEvent: { cardId: "$self" },
      effect: { kind: "trashRandomInstalledRunnerCard", cardTypes: ["resource"] },
    },
  ],
};

export default aboveTheLaw;
