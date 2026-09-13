import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Malapert Data Vault (Upgrade, cost 1, trash 4). Printed text: "Whenever
 * you score an agenda from the root of this server, you may search R&D for
 * 1 non-agenda card and reveal it. (Shuffle R&D after searching it.) Add
 * that card to HQ." The Corp chooses the card (one option per distinct
 * card), or declines.
 */
const malapertDataVault: CardScript = {
  code: asCardCode("30066"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      effect: {
        kind: "ifThen",
        condition: { kind: "selfServerEqualsEventServer" },
        then: {
          kind: "chooseCards",
          side: "corp",
          pool: { zone: "rdNonAgenda" },
          action: { kind: "moveToHQ", reveal: true },
          count: 1,
          optional: true,
          text: "Malapert Data Vault: you may search R&D for a non-agenda card to add to HQ",
          afterwards: { kind: "shuffleRD" },
        },
      },
    },
  ],
};

export default malapertDataVault;
