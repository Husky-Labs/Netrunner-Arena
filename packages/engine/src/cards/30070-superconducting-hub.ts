import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Superconducting Hub (Agenda). Printed text: "When you score this agenda,
 * you may draw 2 cards. You get +2 maximum hand size."
 *
 * The "may" always draws (see docs/RULES_QUESTIONS.md — costless "you may"
 * always happens). The persistent "+2 max hand size while scored" static is
 * modeled as a one-time permanent `handSizeModifier` bump applied at score
 * time: a scored agenda never leaves the score area in practice, so this is
 * observably identical without needing a general static-effects layer yet.
 */
const superconductingHub: CardScript = {
  code: asCardCode("30070"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      matchEvent: { cardId: "$self" },
      effect: {
        kind: "sequence",
        effects: [
          { kind: "drawCards", side: "corp", amount: 2 },
          { kind: "modifyMaxHandSize", side: "corp", amount: 2 },
        ],
      },
    },
  ],
};

export default superconductingHub;
