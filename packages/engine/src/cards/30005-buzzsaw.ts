import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Buzzsaw (Icebreaker - Decoder). Printed text: "Interface -> 1 credit: Break up to 2 code gate subroutines. 3 credits: +1 strength." */
const buzzsaw: CardScript = {
  code: asCardCode("30005"),
  breakAbilities: [{ cost: { credits: 1 }, subtypeFilter: ["Code Gate"], maxSubs: 2 }],
  pumpAbilities: [{ cost: { credits: 3 }, strengthBoost: 1 }],
};

export default buzzsaw;
