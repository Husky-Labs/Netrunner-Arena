import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Ansel 1.0 (Sentry - Bioroid - Destroyer, cost 6, str 4). Printed text:
 * "Lose [click]: Break 1 subroutine on this ice. Only the Runner can use
 * this ability. Subroutine Trash 1 installed Runner card. Subroutine You
 * may install 1 card from HQ or Archives. Subroutine The Runner cannot
 * steal or trash Corp cards for the remainder of this run."
 *
 * The Corp chooses which Runner card to trash. For the install it may
 * choose an agenda, asset, upgrade or piece of ice from HQ or Archives,
 * then where it goes among the legal destinations it can pay the install
 * cost for. The remaining subroutines resolve once it has.
 */
const ansel10: CardScript = {
  code: asCardCode("30038"),
  breakAbilities: [{ cost: { clicks: 1 }, selfBreak: true, maxSubs: 1 }],
  subroutines: [
    {
      text: "Trash 1 installed Runner card.",
      effect: {
        kind: "chooseCards",
        side: "corp",
        pool: { zone: "installedRunner" },
        action: { kind: "trash" },
        count: 1,
        text: "Ansel 1.0: choose an installed Runner card to trash",
      },
    },
    {
      text: "You may install 1 card from HQ or Archives.",
      effect: {
        kind: "chooseCards",
        side: "corp",
        pool: { zone: "hqOrArchives", cardTypes: ["agenda", "asset", "upgrade", "ice"] },
        action: { kind: "install" },
        count: 1,
        optional: true,
        text: "Ansel 1.0: you may install a card from HQ or Archives",
      },
    },
    { text: "The Runner cannot steal or trash Corp cards for the remainder of this run.", effect: { kind: "preventStealAndTrashForRun" } },
  ],
};

export default ansel10;
