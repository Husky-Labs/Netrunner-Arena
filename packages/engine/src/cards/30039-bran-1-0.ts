import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Brân 1.0 (Barrier - Bioroid, cost 6, str 6). Printed text: "Lose
 * [click]: Break 1 subroutine on this ice. Only the Runner can use this
 * ability. Subroutine You may install 1 piece of ice from HQ or Archives
 * directly inward from this ice, ignoring all costs. Subroutine End the
 * run. Subroutine End the run."
 *
 * The Corp may choose a piece of ice from HQ or Archives; it goes in
 * directly inward of Brân for free. The run keeps its place at Brân, so
 * if it gets past Brân the Runner approaches the new ice next.
 */
const bran10: CardScript = {
  code: asCardCode("30039"),
  breakAbilities: [{ cost: { clicks: 1 }, selfBreak: true, maxSubs: 1 }],
  subroutines: [
    {
      text: "You may install 1 piece of ice from HQ or Archives directly inward from this ice, ignoring all costs.",
      effect: {
        kind: "chooseCards",
        side: "corp",
        pool: { zone: "hqOrArchives", cardTypes: ["ice"] },
        action: { kind: "installIceInwardOfSelf" },
        count: 1,
        optional: true,
        text: "Brân 1.0: you may install a piece of ice from HQ or Archives inward of Brân",
      },
    },
    { text: "End the run.", effect: { kind: "endTheRun" } },
    { text: "End the run.", effect: { kind: "endTheRun" } },
  ],
};

export default bran10;
