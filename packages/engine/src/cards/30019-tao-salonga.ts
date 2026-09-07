import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Tāo Salonga: Telepresence Magician (Identity - Natural). Printed text: "Whenever an agenda is scored or stolen, you may swap 2 installed pieces of ice." Which 2 is randomized (see docs/RULES_QUESTIONS.md). */
const taoSalonga: CardScript = {
  code: asCardCode("30019"),
  triggers: [
    { window: "scored", effect: { kind: "swapRandomTwoInstalledIce" } },
    { window: "stolen", effect: { kind: "swapRandomTwoInstalledIce" } },
  ],
};

export default taoSalonga;
