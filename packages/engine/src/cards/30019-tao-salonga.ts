import { asCardCode } from "@netrunner/data";
import type { CardScript, Effect } from "./types.js";

const swapTwoIce: Effect = {
  kind: "ifThen",
  condition: { kind: "installedIceAtLeast", amount: 2 },
  then: {
    kind: "chooseCards",
    side: "runner",
    pool: { zone: "installedIce" },
    action: { kind: "chooseIceToSwapWith" },
    count: 1,
    optional: true,
    text: "Tāo Salonga: you may swap 2 installed pieces of ice. Choose the first",
  },
};

/** Tāo Salonga: Telepresence Magician (Identity - Natural). Printed text: "Whenever an agenda is scored or stolen, you may swap 2 installed pieces of ice." The Runner chooses both pieces of ice, or declines. */
const taoSalonga: CardScript = {
  code: asCardCode("30019"),
  triggers: [
    { window: "scored", effect: swapTwoIce },
    { window: "stolen", effect: swapTwoIce },
  ],
};

export default taoSalonga;
