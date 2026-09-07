import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Jinteki: Restoring Humanity (Identity). Printed text: "When your discard
 * phase ends, if there is a facedown card in Archives, gain 1 credit."
 */
const jintekiRestoringHumanity: CardScript = {
  code: asCardCode("30043"),
  triggers: [
    {
      window: "corp-discard-ends",
      side: "corp",
      effect: {
        kind: "ifThen",
        condition: { kind: "archivesFaceDownNonEmpty" },
        then: { kind: "gainCredits", side: "corp", amount: 1 },
      },
    },
  ],
};

export default jintekiRestoringHumanity;
