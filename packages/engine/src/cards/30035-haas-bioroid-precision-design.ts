import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Haas-Bioroid: Precision Design (Identity). Printed text: "You get +1
 * maximum hand size. Whenever you score an agenda, you may add 1 card from
 * Archives to HQ." `onInstall` is resolved once at game setup for
 * identities (see state/game.ts's `newGame`) since they're never installed
 * via the normal install action. The "may add 1 card" always adds one if
 * Archives is non-empty, and picks randomly when there's a choice (see
 * docs/RULES_QUESTIONS.md).
 */
const haasBioroidPrecisionDesign: CardScript = {
  code: asCardCode("30035"),
  onInstall: { kind: "modifyMaxHandSize", side: "corp", amount: 1 },
  triggers: [{ window: "scored", side: "corp", effect: { kind: "moveRandomCardArchivesToHQ" } }],
};

export default haasBioroidPrecisionDesign;
