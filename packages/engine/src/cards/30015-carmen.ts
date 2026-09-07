import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Carmen (Icebreaker - Killer). Printed text: "If you made a successful run
 * this turn, this program costs 2 credits less to install. Interface -> 1
 * credit: Break 1 sentry subroutine. 2 credits: +3 strength."
 */
const carmen: CardScript = {
  code: asCardCode("30015"),
  installCostDiscount: { condition: { kind: "madeSuccessfulRunThisTurn" }, amount: 2 },
  breakAbilities: [{ cost: { credits: 1 }, subtypeFilter: ["Sentry"], maxSubs: 1 }],
  pumpAbilities: [{ cost: { credits: 2 }, strengthBoost: 3 }],
};

export default carmen;
