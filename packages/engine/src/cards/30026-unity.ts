import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Unity (Icebreaker - Decoder). Printed text: "Interface -> 1 credit: Break 1 code gate subroutine. 1 credit: +X strength. X is equal to the number of installed icebreakers (including this one)." */
const unity: CardScript = {
  code: asCardCode("30026"),
  breakAbilities: [{ cost: { credits: 1 }, subtypeFilter: ["Code Gate"], maxSubs: 1 }],
  pumpAbilities: [{ cost: { credits: 1 }, strengthBoost: 0, strengthBoostPerInstalledIcebreaker: 1 }],
};

export default unity;
