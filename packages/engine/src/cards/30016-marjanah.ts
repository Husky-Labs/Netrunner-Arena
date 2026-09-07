import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Marjanah (Icebreaker - Fracter). Printed text: "Interface -> 2 credits:
 * Break 1 barrier subroutine. If you made a successful run this turn, this
 * ability costs 1 credit less to use. 1 credit: +1 strength."
 */
const marjanah: CardScript = {
  code: asCardCode("30016"),
  breakAbilities: [
    {
      cost: { credits: 2 },
      subtypeFilter: ["Barrier"],
      maxSubs: 1,
      costDiscount: { condition: { kind: "madeSuccessfulRunThisTurn" }, amount: 1 },
    },
  ],
  pumpAbilities: [{ cost: { credits: 1 }, strengthBoost: 1 }],
};

export default marjanah;
