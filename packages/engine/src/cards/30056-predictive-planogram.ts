import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Predictive Planogram (Operation). Printed text: "Resolve 1 of the
 * following. If the Runner is tagged, you may resolve both instead. * Gain
 * 3 credits. * Draw 3 cards." The untagged modal choice always picks
 * credits (see docs/RULES_QUESTIONS.md — modal choices aren't real prompts
 * yet); tagged always resolves both, per "you may... both" simplified the
 * same way as other costless "may" text.
 */
const predictivePlanogram: CardScript = {
  code: asCardCode("30056"),
  onPlay: {
    kind: "ifThen",
    condition: { kind: "runnerTagged" },
    then: {
      kind: "sequence",
      effects: [
        { kind: "gainCredits", side: "corp", amount: 3 },
        { kind: "drawCards", side: "corp", amount: 3 },
      ],
    },
    else: { kind: "gainCredits", side: "corp", amount: 3 },
  },
};

export default predictivePlanogram;
