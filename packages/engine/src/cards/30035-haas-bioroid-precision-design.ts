import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Haas-Bioroid: Precision Design (Identity). Printed text: "You get +1
 * maximum hand size. Whenever you score an agenda, you may add 1 card from
 * Archives to HQ." `onInstall` is resolved once at game setup for
 * identities (see state/game.ts's `newGame`) since they're never installed
 * via the normal install action. The Corp chooses the card, or declines.
 */
const haasBioroidPrecisionDesign: CardScript = {
  code: asCardCode("30035"),
  onInstall: { kind: "modifyMaxHandSize", side: "corp", amount: 1 },
  triggers: [
    {
      window: "scored",
      side: "corp",
      effect: {
        kind: "chooseCards",
        side: "corp",
        pool: { zone: "archives" },
        action: { kind: "moveToHQ" },
        count: 1,
        optional: true,
        text: "Haas-Bioroid: you may add 1 card from Archives to HQ",
      },
    },
  ],
};

export default haasBioroidPrecisionDesign;
